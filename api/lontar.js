const base = 'https://fbgmhhdbzzbujdlrbncw.supabase.co';
const actions = ['catalog','orders','notices','read','checkout','status','save','remove'];
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = (code,message)=>res.status(code).json({error:{message}});
  if(req.method!=='POST') return fail(405,'Gunakan POST');
  const {SHEETS_URL,SHEETS_SECRET,SUPABASE_PUBLIC_KEY}=process.env;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(SHEETS_URL)||!(SHEETS_SECRET?.length>=32)||!SUPABASE_PUBLIC_KEY)
    return fail(503,'Konfigurasi Vercel belum lengkap');
  try {
    const {action,input={}}=req.body||{};
    if(!actions.includes(action)||JSON.stringify(input).length>24000) return fail(400,'Permintaan tidak sesuai');
    let actor=null;
    if(req.headers.authorization){
      const headers={apikey:SUPABASE_PUBLIC_KEY,Authorization:req.headers.authorization};
      const auth=await fetch(base+'/auth/v1/user',{headers,signal:AbortSignal.timeout(8000)}).catch(()=>null);
      if(!auth || auth.status>=500) return fail(503,'Layanan akun belum bisa dihubungi. Coba lagi sebentar lagi.');
      if(auth.status===429) return fail(429,'Terlalu banyak permintaan. Tunggu sebentar sebelum mencoba lagi.');
      if(!auth.ok) return fail(401,'Silakan login ulang');
      const {id}=await auth.json();
      if(!id) return fail(401,'Login tidak valid');
      const profile=await fetch(base+'/rest/v1/profiles?select=id,role,full_name&id=eq.'+encodeURIComponent(id),{headers});
      if(!profile.ok) return fail(503,'Profil tidak tersedia');
      const [p]=await profile.json();
      if(p?.id!==id) return fail(403,'Profil tidak ditemukan');
      actor={id,name:p.full_name,admin:p.role==='admin'};
    }
    if(!actor&&action!=='catalog') return fail(401,'Silakan login');
    const r=await fetch(SHEETS_URL,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({secret:SHEETS_SECRET,actor,action,input}),signal:AbortSignal.timeout(25000)});
    if(!r.ok) throw Error();
    const result=await r.json();
    return res.status(result.error?400:200).json(result);
  }catch{return fail(502,'Koneksi terputus. Cek riwayat pesanan sebelum mencoba lagi.')}
};
