// Demo domain logic, shared by the app and test suite. Amounts are USD.
export const CATEGORIES=['Vehicles','Watches & jewellery','Electronics','Machinery & equipment','Business supplies','Industrial & wholesale','Home & lifestyle','Other legal goods'];
export const PLANS=[
 {name:'Pay as you go',price:0,limit:null,features:['No monthly commitment','Per-order sourcing fee','Quote comparison and order tracking']},
 {name:'Starter',price:99,limit:3,features:['3 active requests','Standard sourcing and quotations','Order tracking']},
 {name:'Business',price:199,limit:10,features:['10 active requests','Priority sourcing','Supplier comparison and negotiation']},
 {name:'Enterprise',price:500,limit:30,features:['30 active requests','Dedicated procurement support','Multi-order management and reporting']}
];
export const STAGES=['Submitted','Sourcing','Quotes ready','Awaiting payment','Funds held (demo)','In transit','Delivered','Completed'];
export const TERMINAL=['Cancelled','Completed','Disputed'];
export const now=()=>new Date().toISOString();
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
export function feeFor(value){const rate=value<1000?.1:value<10000?.07:value<50000?.05:value<=250000?.03:null;return rate===null?null:Math.max(25,Math.round(value*rate*100)/100)}
export function totals(r,q){
 const fee=r.feeType==='One-time'?q.fee:0;
 const total=Math.round((q.price+q.shipping+q.other+fee)*100)/100;
 return {product:q.price,shipping:q.shipping,other:q.other,fee,total};
}
const event=(label,actor='System')=>({at:now(),label,actor});
export function activity(r,label,actor){r.events.unshift(event(label,actor));r.updated=now()}
export function createRequest(data){
 if(!data.title?.trim()||!data.category||!data.destination?.trim()||!data.details?.trim()||!(Number(data.quantity)>0)||!Number.isFinite(Number(data.budget))||Number(data.budget)<0)throw Error('Complete the required fields with valid values.');
 return {...data,id:'PR-'+uid().slice(0,8).toUpperCase(),title:data.title.trim(),quantity:Number(data.quantity),budget:Number(data.budget),status:'Submitted',created:now(),updated:now(),quotes:[],selectedQuote:null,payment:null,tracking:null,events:[event('Request submitted','Buyer')],messages:[]};
}
export function addQuote(r,data){
 if(!['Submitted','Sourcing','Quotes ready'].includes(r.status))throw Error('Quotes can only be added before approval.');
 if(!data.supplier?.trim()||!data.eta?.trim()||!data.notes?.trim()||![data.price,data.shipping,data.other,data.fee].every(x=>Number.isFinite(x)&&x>=0)||data.price<=0)throw Error('Enter a supplier, valid costs, delivery estimate and quote terms.');
 const quote={...data,id:uid()};
 r.quotes.push(quote);r.status='Quotes ready';activity(r,'Quotation added: '+quote.supplier,'Operations');return quote;
}
export function transition(r,action,data={}){
 const allowed={source:['Submitted'],approve:['Quotes ready'],pay:['Awaiting payment'],dispatch:['Funds held (demo)'],delivered:['In transit'],release:['Delivered'],cancel:['Submitted','Sourcing','Quotes ready','Awaiting payment'],dispute:['Funds held (demo)','In transit','Delivered'],refund:['Disputed']};
 if(!allowed[action]?.includes(r.status))throw Error('This action is not available at the current stage.');
 switch(action){
 case 'source':r.status='Sourcing';activity(r,'Sourcing started','Operations');break;
 case 'approve':{const q=r.quotes.find(x=>x.id===data.quoteId);if(!q)throw Error('Quotation not found.');r.selectedQuote=q.id;r.status='Awaiting payment';activity(r,'Accepted quotation from '+q.supplier,'Buyer');break}
 case 'pay':{const q=r.quotes.find(x=>x.id===r.selectedQuote);if(!q)throw Error('No accepted quotation.');r.payment={id:'DEMO-'+uid().slice(0,8).toUpperCase(),...totals(r,q),state:'Held (simulated)',paidAt:now()};r.status='Funds held (demo)';activity(r,'Simulated payment held — no money moved','Buyer');break}
 case 'dispatch':if(!data.carrier?.trim()||!data.number?.trim())throw Error('Carrier and tracking reference are required.');r.tracking={carrier:data.carrier,number:data.number,eta:data.eta||'',url:data.url||''};r.status='In transit';activity(r,'Shipment dispatched by '+data.carrier,'Operations');break;
 case 'delivered':r.status='Delivered';activity(r,'Delivery reported by supplier / operations','Operations');break;
 case 'release':r.status='Completed';r.payment.state='Released (simulated)';r.payment.completedAt=now();activity(r,'Buyer confirmed delivery; demo funds released','Buyer');break;
 case 'cancel':r.status='Cancelled';activity(r,'Request cancelled before payment',data.actor||'Buyer');break;
 case 'dispute':if(!data.reason?.trim())throw Error('Please provide a reason.');r.status='Disputed';r.dispute=data.reason;r.payment.state='Frozen (simulated)';activity(r,'Dispute raised; simulated funds frozen','Buyer');break;
 case 'refund':r.status='Cancelled';r.payment.state='Refunded (simulated)';r.payment.completedAt=now();activity(r,'Demo dispute resolved by simulated refund','Operations');break;
 }
 return r;
}
export function seedState(){
 const suppliers=[
  {id:'S1',name:'Atlas Electronics (demo)',category:'Electronics',country:'United Arab Emirates',contact:'demo@example.com',notes:'Example supplier record; not verified.'},
  {id:'S2',name:'Meridian Auto (demo)',category:'Vehicles',country:'Germany',contact:'',notes:'Example supplier record; not verified.'},
  {id:'S3',name:'Pacific Industrial (demo)',category:'Machinery & equipment',country:'Singapore',contact:'',notes:'Example supplier record; not verified.'}
 ];
 const r1=createRequest({title:'MacBook Pro 16-inch',category:'Electronics',quantity:2,budget:8000,destination:'Dubai, UAE',details:'Two new sealed units with 1 TB storage and international warranty.',deadline:'',link:'',feeType:'Subscription'});
 r1.id='PR-1048';transition(r1,'source');addQuote(r1,{supplier:suppliers[0].name,price:7340,shipping:140,other:0,fee:0,eta:'5–7 business days',notes:'New, sealed units; quoted shipping included separately.'});addQuote(r1,{supplier:'Northstar Devices (demo)',price:7550,shipping:90,other:0,fee:0,eta:'3–5 business days',notes:'Standard warranty, faster dispatch.'});
 const r2=createRequest({title:'Porsche 911 Carrera S',category:'Vehicles',quantity:1,budget:115000,destination:'Tbilisi, Georgia',details:'Clean title, low mileage, EU specification preferred.',deadline:'',link:'',feeType:'One-time'});r2.id='PR-1047';transition(r2,'source');
 const r3=createRequest({title:'CNC milling machine',category:'Machinery & equipment',quantity:1,budget:65000,destination:'Port Louis, Mauritius',details:'3-axis machine, certified refurbished acceptable.',deadline:'',link:'',feeType:'Subscription'});r3.id='PR-1046';transition(r3,'source');const q3=addQuote(r3,{supplier:suppliers[2].name,price:58000,shipping:3800,other:0,fee:0,eta:'3–4 weeks',notes:'Inspection required before shipment.'});transition(r3,'approve',{quoteId:q3.id});transition(r3,'pay');transition(r3,'dispatch',{carrier:'Example Freight (demo)',number:'DEMO-TRK-1046',eta:'',url:''});
 const r4=createRequest({title:'Mechanical wristwatch',category:'Watches & jewellery',quantity:1,budget:3500,destination:'Dubai, UAE',details:'Pre-owned, authenticated and with original documents.',deadline:'',link:'',feeType:'One-time'});r4.id='PR-1045';const q4=addQuote(r4,{supplier:'Example Watch Dealer (demo)',price:3000,shipping:60,other:0,fee:210,eta:'2 weeks',notes:'Authenticated example.'});transition(r4,'approve',{quoteId:q4.id});transition(r4,'pay');transition(r4,'dispatch',{carrier:'Example Courier (demo)',number:'DEMO-TRK-1045'});transition(r4,'delivered');transition(r4,'release');
 return {version:1,profile:{name:'Jordan Davis',email:'jordan@example.com',type:'Individual',company:'',destination:'Dubai, UAE'},plan:'Business',requests:[r1,r2,r3,r4],suppliers};
}
