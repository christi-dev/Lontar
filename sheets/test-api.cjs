const handler=require('../api/lontar.js');
const assert=require('node:assert/strict');
Object.assign(process.env,{SHEETS_URL:'https://script.google.com/macros/s/demo/exec',SHEETS_SECRET:'x'.repeat(40),SUPABASE_PUBLIC_KEY:'demo'});
const res={setHeader(){},status(s){this.code=s;return this},json(v){this.result=v}};
let delivered;
global.fetch=async (url,opt)=>{
 if(url.endsWith('/user'))return Response.json({id:'A'});
 if(url.includes('/profiles?'))return Response.json([{id:'A',role:'user',full_name:'Ali'}]);
 delivered=JSON.parse(opt.body);
 return Response.json({data:[]});
};
(async()=>{
 const req={headers:{},method:'POST',body:{action:'orders',actor:{admin:true}}};
 await handler(req,res);
 assert.equal(res.code,401);
 req.headers.authorization='Bearer mock';
 await handler(req,res);
 assert.equal(res.code,200);
 assert.equal(delivered.actor.admin,false);
 assert.equal(delivered.actor.id,'A');
 assert.equal(delivered.actor.name,'Ali');
 req.body.action='importSnapshot';
 await handler(req,res);
 assert.equal(res.code,400);
 console.log('OK: proxy, auth, role, action allowlist');
})();
