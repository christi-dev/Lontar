// Bound to the private Lontar spreadsheet. Enable advanced Google Sheets service v4.
const columns = {
  "products": "id name size price stock image_url description is_active created_at updated_at",
  "orders": "id user_id customer_name address payment_method subtotal shipping_fee total status created_at updated_at request_id",
  "order_items": "id order_id product_id product_name price quantity",
  "notifications": "id user_id for_admin text is_read created_at"
};
const statuses = ['Driver Menuju Toko','Driver Mengambil Pesanan','Driver Antar ke Alamat'];
const payments = ['Transfer BCA','Transfer Mandiri','Transfer BRI','QRIS','COD'];
function setup(){
  const props=PropertiesService.getScriptProperties();
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  for(const key of Object.keys(columns)) table(ss,key);
  props.setProperty('BOOK',ss.getId());
  if(!props.getProperty('SHEETS_SECRET')) props.setProperty('SHEETS_SECRET',Utilities.getUuid()+Utilities.getUuid());
  Sheets.Spreadsheets.get(ss.getId(),{fields:'spreadsheetId'});
}
function check(ok,message){
  if(!ok) throw {publicMessage:message||'Data tidak valid'};
}
function table(ss,key){
  const tab=ss.getSheetByName(key);
  const [head,...values]=tab.getDataRange().getValues();
  const names=columns[key].split(' ');
  check(head.slice(0,names.length).join(' ')===columns[key],'Periksa kolom '+key);
  const rows=values.map((r,i)=>{
    const obj={row:i+1};
    names.forEach((n,j)=>obj[n]=r[j] instanceof Date?r[j].toISOString():r[j]);
    return obj;
  }).filter(o=>o.id!=='');
  check(new Set(rows.map(r=>String(r.id))).size===rows.length,'ID ganda pada '+key);
  return {id:tab.getSheetId(),names,rows};
}
function encode(t,o){
  return {values:t.names.map(k=>{
    const v=o[k]??'';
    return {userEnteredValue:{[typeof v==='number'?'numberValue':typeof v==='boolean'?'boolValue':'stringValue']:v}};
  })};
}
function doPost(e){
  const json=x=>ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
  const lock=LockService.getScriptLock();
  try{
    const req=JSON.parse(e.postData.contents);
    const props=PropertiesService.getScriptProperties();
    const secret=props.getProperty('SHEETS_SECRET');
    check(secret && req.secret===secret,'Akses ditolak');
    check(lock.tryLock(12000),'Toko sibuk. Coba lagi.');
    const ss=SpreadsheetApp.openById(props.getProperty('BOOK'));
    const requests=[];
    const data=execute(req,k=>table(ss,k),requests);
    if(requests.length) Sheets.Spreadsheets.batchUpdate({requests},ss.getId());
    return json({data});
  }catch(err){
    return json({error:{message:err.publicMessage||'Operasi Sheets gagal. Periksa riwayat dan konfigurasi.'}});
  }finally{if(lock.hasLock())lock.releaseLock()}
}
function execute({action,actor:u,input:p},load,ops){
  const now=new Date().toISOString(), uid=()=>Utilities.getUuid();
  function write(t,o){
    const rows=[encode(t,o)],fields='userEnteredValue';
    ops.push(o.row?{updateCells:{start:{sheetId:t.id,rowIndex:o.row,columnIndex:0},rows,fields}}:
      {appendCells:{sheetId:t.id,rows,fields}});
  }
  function notice(id,text){
    write(load('notifications'),{id:uid(),user_id:id,for_admin:!id,text,is_read:false,created_at:now});
  }
  if(action==='catalog')return load('products').rows.filter(x=>u?.admin||x.is_active===true);
  check(u&&u.id,'Silakan login');
  if(action==='notices'||action==='read'){
    const n=load('notifications'),mine=n.rows.filter(x=>u.admin?x.for_admin===true:x.user_id===u.id);
    if(action==='notices')return mine.reverse().slice(0,30);
    check(Array.isArray(p.ids));
    mine.filter(x=>p.ids.includes(x.id)).forEach(x=>write(n,{...x,is_read:true}));
    return true;
  }
  if(action==='orders'||action==='checkout'){
    const orders=load('orders'),items=load('order_items');
    const detail=o=>({...o,order_items:items.rows.filter(x=>x.order_id===o.id)});
    if(action==='orders')return orders.rows.filter(o=>u.admin||o.user_id===u.id).reverse().map(detail);
    check(!u.admin,'Gunakan akun pelanggan untuk checkout');
    check(/^[a-f0-9-]{36}$/i.test(p.request_id));
    const old=orders.rows.find(o=>o.user_id===u.id&&o.request_id===p.request_id);
    if(old)return detail(old);
    check(typeof p.p_address==='string'&&p.p_address.trim().length>=3&&p.p_address.length<=800,'Periksa alamat');
    check(payments.includes(p.p_payment_method),'Metode pembayaran tidak valid');
    check(Array.isArray(p.p_items)&&p.p_items.length>0&&p.p_items.length<=100);
    const products=load('products'),id='ORD-'+uid().slice(0,13).toUpperCase(),seen=new Set();
    let subtotal=0;
    const lines=p.p_items.map(({product_id,quantity,price})=>{
      const a=products.rows.find(x=>x.id===product_id&&x.is_active===true);
      check(a&&!seen.has(product_id),'Produk tidak tersedia atau ganda');
      seen.add(product_id);
      check(Number.isSafeInteger(quantity)&&quantity>0&&Number.isSafeInteger(a.stock)&&quantity<=a.stock,'Stok tidak cukup');
      check(Number.isSafeInteger(a.price)&&a.price>=0&&price===a.price,'Harga berubah. Perbarui keranjang.');
      subtotal+=quantity*a.price;
      write(products,{...a,stock:a.stock-quantity,updated_at:now});
      return {id:uid(),order_id:id,product_id,product_name:a.name,quantity,price:a.price};
    });
    check(Number.isSafeInteger(subtotal+15000));
    const order={id,user_id:u.id,customer_name:u.name||'Pelanggan',address:p.p_address.trim(),
      payment_method:p.p_payment_method,subtotal,shipping_fee:15000,total:subtotal+15000,
      status:statuses[0],created_at:now,updated_at:now,request_id:p.request_id};
    write(orders,order);
    lines.forEach(l=>write(items,l));
    notice('','Pesanan baru '+id);
    notice(u.id,'Pesanan '+id+' diterima');
    return {...order,order_items:lines};
  }
  check(u.admin===true,'Khusus admin');
  if(action==='status'){
    const t=load('orders'),o=t.rows.find(x=>x.id===p.id);
    check(o&&statuses.includes(p.status));
    if(o.status!==p.status){
      write(t,{...o,status:p.status,updated_at:now});
      notice(o.user_id,o.id+' • '+p.status);
    }
    return true;
  }
  const t=load('products'),a=t.rows.find(x=>x.id===p.id);
  if(p.id!=null)check(a&&a.updated_at===p.version,'Data produk berubah. Muat ulang dahulu.');
  if(action==='remove'&&a){
    ops.push({deleteDimension:{range:{sheetId:t.id,dimension:'ROWS',startIndex:a.row,endIndex:a.row+1}}});
    return true;
  }
  const v=p.product;
  check(action==='save'&&v&&typeof v.name==='string'&&v.name.trim()&&typeof v.size==='string'&&v.size.trim());
  check([v.price,v.stock].every(x=>Number.isSafeInteger(x)&&x>=0)&&typeof v.is_active==='boolean');
  check(typeof v.description==='string'&&(!v.image_url||/^(https:\/\/|images\/)/i.test(v.image_url)));
  write(t,{id:a?a.id:uid(),row:a?.row,name:v.name,size:v.size,price:v.price,stock:v.stock,
    description:v.description,image_url:v.image_url||'',is_active:v.is_active,created_at:a?.created_at||now,updated_at:now});
  return true;
}

// Manual, owner-only import from a single SQL snapshot. Never routed through doPost.
function importSnapshot(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  const ui=SpreadsheetApp.getUi();
  const prompt=ui.prompt('Impor satu kali','Tempel JSON dari snapshot.sql. Empat produk contoh akan diganti jika sumber berisi produk.',ui.ButtonSet.OK_CANCEL);
  if(prompt.getSelectedButton()!==ui.Button.OK)return;
  const data=JSON.parse(prompt.getResponseText());
  const lock=LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const props=PropertiesService.getScriptProperties();
    if(props.getProperty('BOOK')!==ss.getId()||props.getProperty('IMPORTED'))throw Error('Jalankan setup dahulu atau periksa riwayat impor.');
    const requests=[];
    for(const key of Object.keys(columns)){
      const t=table(ss,key),rows=data[key];
      if(!Array.isArray(rows)||rows.some(x=>!x.id||t.names.some(n=>n!=='request_id'&&!(n in x)))||
        new Set(rows.map(x=>String(x.id))).size!==rows.length)throw Error('Periksa snapshot '+key);
      if(key==='products'){
        if(t.rows.length!==4||t.rows.some((x,i)=>x.id!==i+1||x.updated_at||x.stock!==[15,8,12,20][i]||x.price!==[75000,120000,90000,55000][i]))
          throw Error('Impor hanya pada spreadsheet awal sebelum ada perubahan.');
        if(!rows.length)continue;
      }else if(t.rows.length)throw Error('Tab sudah terisi: '+key);
      if(!rows.length)continue;
      const tab=ss.getSheetByName(key);
      if(rows.length+1>tab.getMaxRows())requests.push({appendDimension:{sheetId:t.id,dimension:'ROWS',length:rows.length+1-tab.getMaxRows()}});
      requests.push({updateCells:{range:{sheetId:t.id,startRowIndex:1,endRowIndex:Math.max(rows.length,t.rows.length)+1,
        startColumnIndex:0,endColumnIndex:t.names.length},rows:rows.map(x=>encode(t,x)),fields:'userEnteredValue'}});
    }
    if(requests.length){
      Sheets.Spreadsheets.batchUpdate({requests},ss.getId());
      props.setProperty('IMPORTED',new Date().toISOString());
    }
    ss.toast('Impor selesai. Periksa jumlah baris dan total.');
  }finally{lock.releaseLock()}
}
