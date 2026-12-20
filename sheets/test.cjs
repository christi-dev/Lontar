const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execute,columns}=vm.runInNewContext(fs.readFileSync(__dirname+'/Code.gs','utf8')+'\n;({execute,columns})',{Utilities:{getUuid:()=>crypto.randomUUID()}});
const db={};
for(const [id,names] of Object.entries(columns))db[id]={id,names:names.split(' '),rows:[]};
const actor={id:'A',name:'A'},admin={id:'B',admin:true};
db.products.rows=[{row:1,id:1,name:'Original',price:75000,stock:2,is_active:true,updated_at:''}];
function run(action,input={},user=actor){
  const ops=[];
  const result=execute({action,input,actor:user},k=>db[k],ops);
  for(const op of ops){
    const x=op.appendCells||op.updateCells,t=db[x.start?.sheetId||x.sheetId];
    const row=x.start?.rowIndex||t.rows.length+1;
    t.rows[row-1]={row,...Object.fromEntries(x.rows[0].values.map((v,i)=>[t.names[i],Object.values(v.userEnteredValue)[0]]))};
  }
  return result;
}
const p={p_address:'=TEST()',p_payment_method:'COD',request_id:crypto.randomUUID(),p_items:[{product_id:1,quantity:2,price:75000}]};
assert.throws(()=>run('checkout',p,null));
assert.throws(()=>run('checkout',{...p,p_items:[{...p.p_items[0],price:1}]}));
assert.throws(()=>run('checkout',{...p,p_items:[...p.p_items,...p.p_items]}));
assert.equal(db.products.rows[0].stock,2);
const order=run('checkout',p);
assert.equal(order.total,165000);
assert.equal(run('checkout',p).id,order.id);
assert.equal(db.orders.rows.length,1);
assert.equal(db.products.rows[0].stock,0);
assert.throws(()=>run('checkout',{...p,request_id:crypto.randomUUID()}));
assert.equal(run('orders',{}, {id:'C'}).length,0);
assert.equal(run('orders')[0].order_items[0].quantity,2);
assert.throws(()=>run('remove',{id:1}));
assert.throws(()=>run('save',{id:1,version:''},admin));
const change={id:order.id,status:'Driver Antar ke Alamat'};
assert.throws(()=>run('status',change));
run('status',change,admin);
assert.equal(run('orders')[0].status,change.status);
assert.equal(run('notices',{},admin).length,1);
assert.equal(run('notices')[0].is_read,false);
run('read',{ids:run('notices').map(n=>n.id)});
assert.equal(run('notices')[0].is_read,true);
console.log('OK: checkout, stock, price, duplicate, privacy, admin, notifications');
