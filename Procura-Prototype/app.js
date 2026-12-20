import {CATEGORIES,PLANS,STAGES,TERMINAL,now,uid,money,feeFor,totals,activity,createRequest,addQuote,transition,seedState} from './model.js';
const $=s=>document.querySelector(s);
const KEY='procura-demo-v1';
let state;
try{state=JSON.parse(localStorage.getItem(KEY)||'null')}catch{}
if(state?.version!==1||!Array.isArray(state.requests)||!Array.isArray(state.suppliers))state=seedState();
let role='buyer',page='home',filter='All',search='',selected=null,toastTimer;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const date=v=>v?new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const safeUrl=v=>{try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
function save(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{toast('Browser storage is full or unavailable. Changes may not persist.');}}
const statusColor=s=>s==='Completed'?'green':s==='Disputed'||s==='Cancelled'?'red':['Quotes ready','Awaiting payment','Delivered'].includes(s)?'amber':['Funds held (demo)','In transit'].includes(s)?'blue':'';
const pill=s=>'<span class="pill '+statusColor(s)+'">'+esc(s)+'</span>';
const brand='<div class="brand"><span class="brandmark">p.</span>procura</div>';
const tabdefs=()=>role==='buyer'?[['home','⌂','Home'],['requests','▤','Requests'],['plans','◇','Plans'],['account','◉','Account']]:[['home','▦','Overview'],['requests','▤','Requests'],['suppliers','◎','Suppliers'],['orders','▣','Orders'],['account','◉','Account']];
const btn=(label,act,opts='')=>'<button type="button" class="btn '+opts+'" data-act="'+act+'">'+label+'</button>';
const empty=(title,body)=>'<div class="card empty"><h3>'+esc(title)+'</h3><p class="muted small">'+esc(body)+'</p></div>';
const mark=c=>({'Vehicles':'AU','Watches & jewellery':'WJ','Electronics':'EL','Machinery & equipment':'ME','Business supplies':'BS','Industrial & wholesale':'IN','Home & lifestyle':'HL'})[c]||'PR';
const nav=()=>tabdefs().map(([key,icon,label])=>'<button class="nav-btn '+(page===key||(page==='detail'&&key==='requests')?'active':'')+'" data-nav="'+key+'" '+(page===key?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon+'</span><span>'+label+'</span></button>').join('');
const title=(h,sub,action='')=>'<div class="title-row"><div><h1>'+esc(h)+'</h1>'+ (sub?'<p class="muted">'+esc(sub)+'</p>':'')+'</div>'+action+'</div>';
function chrome(){
 const initials=state.profile.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
 $('#sidebar').innerHTML=brand+'<div class="nav-label">'+(role==='buyer'?'BUYER WORKSPACE':'OPERATIONS WORKSPACE')+'</div><nav class="stack" aria-label="Desktop navigation">'+nav()+'</nav><div class="sidebar-foot"><div class="strong">Prototype environment</div><p>Local demo data · No real payments</p></div>';
 $('#topbar').innerHTML=brand+'<div class="desktop-title">'+(role==='buyer'?'Buyer workspace':'Operations workspace')+'</div><div class="header-actions"><span class="demo-tag">DEMO</span><button class="role-btn" data-act="switch-role">'+(role==='buyer'?'Switch to admin':'Switch to buyer')+'</button><div class="avatar" aria-label="Current demo user">'+(role==='buyer'?esc(initials):'OP')+'</div></div>';
 $('#bottomnav').innerHTML=nav();
}
function go(p,id=null){page=p;selected=id;filter='All';search='';render();window.scrollTo(0,0);$('#main').focus({preventScroll:true})}
function openRequest(id){go('detail',id)}
function card(r){return '<button type="button" class="card request-card" data-open="'+esc(r.id)+'"><div class="request-top"><span class="item-mark">'+mark(r.category)+'</span><div class="request-info"><div class="row top wrap"><h3>'+esc(r.title)+'</h3>'+pill(r.status)+'</div><p class="muted small">'+esc(r.id)+' · '+esc(r.category)+'</p><p class="muted small">'+esc(r.destination)+' · Qty '+esc(r.quantity)+'</p></div></div><div class="card-foot"><span class="small strong">'+(r.budget?money(r.budget)+' budget':'Open budget')+'</span><span class="small strong" style="color:var(--green)">'+(role==='buyer'?'View request':'Manage request')+' →</span></div></button>'}
const stat=(label,value,note)=>'<div class="stat"><div class="stat-label">'+label+'</div><div class="number">'+value+'</div><div class="stat-note">'+note+'</div></div>';
function home(){
 const rs=state.requests,active=rs.filter(r=>!TERMINAL.includes(r.status)).length,quotes=rs.filter(r=>r.status==='Quotes ready').length,shipped=rs.filter(r=>['In transit','Delivered'].includes(r.status)).length,complete=rs.filter(r=>r.status==='Completed').length;
 const first=state.profile.name.split(' ')[0];
 if(role==='buyer')return '<div class="hero"><div class="hero-content"><div class="eyebrow">Your personal procurement desk</div><h1>What do you need, '+esc(first)+'?</h1><p>Tell us what you are looking for. We’ll source options, negotiate and coordinate delivery.</p>'+btn('+ New procurement request','new')+'</div></div><div class="stats">'+stat('Active requests',active,'In your pipeline')+stat('Quotes to review',quotes,'Awaiting your decision')+stat('In delivery',shipped,'Orders on the move')+stat('Completed',complete,'Successfully closed')+'</div><div class="split"><section><div class="section-head"><h2>Recent requests</h2><button class="btn ghost" data-nav="requests">View all →</button></div><div class="stack">'+(rs.length?rs.slice(0,4).map(card).join(''):empty('No requests yet','Create your first procurement request.'))+'</div></section><section><div class="section-head"><h2>Your service plan</h2></div><div class="card quick-card"><span class="pill green">'+esc(state.plan)+'</span><h3 style="margin-top:12px">Procurement, on your terms</h3><p class="muted small">'+(state.plan==='Pay as you go'?'Pay a sourcing fee per order.':'Your plan includes '+PLANS.find(p=>p.name===state.plan).limit+' active subscription requests.')+'</p><button class="btn secondary block" data-nav="plans">Manage membership</button></div><div class="section-head"><h2>How it works</h2></div><div class="card stack"><div><strong>1. Submit a request</strong><p class="muted small">Specify the item, budget and destination.</p></div><div><strong>2. Review quotations</strong><p class="muted small">Compare supplier costs and approve your choice.</p></div><div><strong>3. Pay and receive</strong><p class="muted small">Test the held-payment, shipment and delivery flow.</p></div></div></section></div>';
 const held=rs.filter(r=>['Held (simulated)','Frozen (simulated)'].includes(r.payment?.state)).reduce((s,r)=>s+r.payment.total,0);
 return title('Operations overview','Review sourcing requests and manage fulfilment.',btn('+ Add request','new','compact'))+'<div class="stats">'+stat('Open requests',active,'Active pipeline')+stat('Quotes ready',quotes,'Awaiting approval')+stat('In delivery',shipped,'Awaiting receipt')+stat('Demo funds held',money(held),'Simulated only')+'</div><div class="section-head"><h2>Request pipeline</h2><button class="btn ghost" data-nav="requests">All requests →</button></div><div class="stack">'+(rs.length?rs.map(card).join(''):empty('No requests','New buyer requests appear here.'))+'</div>';
}
function requestsPage(){
 return title(role==='buyer'?'My requests':'All procurement requests','Search and track every procurement.',btn('+ New','new','compact'))+
 '<div class="field" style="margin-bottom:12px"><label class="sr-only" for="search">Search requests</label><input id="search" type="search" placeholder="Search requests by item, ID or destination" value="'+esc(search)+'"></div>'+
 '<div class="filters" aria-label="Filter requests">'+['All','Submitted','Sourcing','Quotes ready','Awaiting payment','Funds held (demo)','In transit','Delivered','Completed','Cancelled','Disputed'].map(f=>'<button class="filter '+(filter===f?'active':'')+'" data-filter="'+f+'" aria-pressed="'+(filter===f)+'">'+f+'</button>').join('')+'</div><div class="stack" id="results">'+requestResults()+'</div>';
}
function requestResults(){const q=search.trim().toLowerCase();const list=state.requests.filter(r=>(filter==='All'||r.status===filter)&&(!q||[r.title,r.id,r.destination,r.category].some(v=>String(v).toLowerCase().includes(q))));return list.length?list.map(card).join(''):empty('No matching requests','Try another filter or create a request.')}
function plansPage(){return title('Membership plans','Choose a monthly plan or pay for individual sourcing.')+'<div class="notice">Demo selection only. No subscription is purchased or renewed.</div><div class="plan-grid">'+PLANS.map(p=>'<div class="card plan-card '+(state.plan===p.name?'selected':'')+'"><div class="row wrap"><h3>'+p.name+'</h3>'+(state.plan===p.name?'<span class="pill green">Current</span>':'')+'</div><div class="plan-price">'+(p.price?'$'+p.price+'<span> / month</span>':'Per order')+'</div><ul>'+p.features.map(x=>'<li>'+x+'</li>').join('')+'</ul><button class="btn '+(state.plan===p.name?'secondary':'')+'" data-plan="'+p.name+'" '+(state.plan===p.name?'disabled':'')+'>'+(state.plan===p.name?'Selected':'Choose '+p.name)+'</button></div>').join('')+'</div><div class="section-head"><h2>One-time procurement pricing</h2></div><div class="card stack">'+[['Under $1,000','10%'],['$1,000–$9,999.99','7%'],['$10,000–$49,999.99','5%'],['$50,000–$250,000','3%'],['Above $250,000','Negotiated']].map(([a,b])=>'<div class="row"><span>'+a+'</span><strong>'+b+'</strong></div>').join('')+'<p class="muted small">Proposed fee based on goods value, $25 minimum. The final fee is disclosed in each quote before acceptance.</p></div>'}
function account(){const p=state.profile;return title('Account','Manage your local demo profile.')+'<div class="split"><div class="card stack"><div class="row"><div><h2>'+esc(p.name)+'</h2><p class="muted small">'+esc(p.email)+'</p></div><span class="pill green">'+esc(p.type)+'</span></div><div class="divider"></div><div><div class="small muted">Organisation</div><strong>'+esc(p.company||'Not specified')+'</strong></div><div><div class="small muted">Delivery destination</div><strong>'+esc(p.destination||'Not specified')+'</strong></div>'+btn('Edit / set up demo profile','profile','secondary')+'</div><div class="stack"><div class="card stack"><h3>Membership</h3><p>'+esc(state.plan)+'</p><button class="btn secondary" data-nav="plans">View plans</button></div><div class="card stack"><h3>Prototype controls</h3><p class="small muted">Data is stored locally in this browser. There is no server, account security or cross-device sync. Use fictional information.</p>'+btn('Switch workspace','switch-role','secondary')+btn('Reset demo data','reset','danger')+'</div></div></div>'}
function suppliersPage(){return title('Supplier directory','Maintain sourcing contacts and notes.',btn('+ Add','supplier','compact'))+'<div class="stack">'+(state.suppliers.length?state.suppliers.map(s=>'<div class="card supplier-card"><div class="row"><div><h3>'+esc(s.name)+'</h3><p class="small muted">'+esc(s.category)+' · '+esc(s.country)+'</p></div><button class="btn secondary compact" data-edit-supplier="'+esc(s.id)+'">Edit</button></div><hr class="divider"><div class="small muted">'+esc(s.contact||'No contact saved')+'</div><p class="small">'+esc(s.notes||'No notes')+'</p></div>').join(''):empty('No suppliers','Add your first supplier.'))+'</div>'}
function orders(){const rs=state.requests.filter(r=>r.payment);return title('Orders & payments','All transactions with a simulated payment record.')+'<div class="notice warn">No real payment is processed. These statuses are a workflow demonstration.</div><div class="stack" style="margin-top:13px">'+(rs.length?rs.map(r=>'<div class="card"><div class="row top"><div><h3>'+esc(r.title)+'</h3><p class="small muted">'+esc(r.id)+'</p></div>'+pill(r.status)+'</div><div class="card-foot"><div><strong>'+money(r.payment.total)+'</strong><div class="small muted">'+esc(r.payment.state)+'</div></div><button class="btn secondary compact" data-open="'+esc(r.id)+'">Manage</button></div></div>').join(''):empty('No orders yet','Paid demo orders appear here.'))+'</div>'}
function priceBreakdown(r,q){const t=totals(r,q);return '<div class="fee-lines"><div class="row"><span>Supplier goods</span><strong>'+money(t.product)+'</strong></div><div class="row"><span>Shipping / insurance</span><strong>'+money(t.shipping)+'</strong></div><div class="row"><span>Other quoted costs</span><strong>'+money(t.other)+'</strong></div><div class="row"><span>Procurement service fee</span><strong>'+money(t.fee)+'</strong></div><div class="row total"><span>Quoted total (USD)</span><span>'+money(t.total)+'</span></div></div>'}
function timeline(r){let i=STAGES.indexOf(r.status);if(i<0)i=0;return '<ol class="timeline">'+STAGES.map((s,index)=>'<li><span class="dot '+(index<i?'done':index===i&&!TERMINAL.includes(r.status)?'now':r.status==='Completed'?'done':'')+'"></span><div><strong class="small">'+(s==='Funds held (demo)'?'Payment held (demo)':s)+'</strong><div class="tiny muted">'+(TERMINAL.includes(r.status)&&r.status!=='Completed'?'':index<i?'Done':index===i?'Current stage':'Upcoming')+'</div></div></li>').join('')+'</ol>'}
function detail(){
 const r=state.requests.find(x=>x.id===selected);if(!r)return empty('Request not found','Return to your requests.');
 const q=r.quotes.find(x=>x.id===r.selectedQuote);
 const buyer=role==='buyer';
 let actions='';
 if(buyer){
 if(r.status==='Awaiting payment')actions+=btn('Simulate protected payment','pay','block');
 if(r.status==='Delivered')actions+=btn('Confirm receipt & release demo funds','release','block');
 if(['Funds held (demo)','In transit','Delivered'].includes(r.status))actions+=btn('Report a problem / dispute','dispute','danger block');
 if(['Submitted','Sourcing','Quotes ready','Awaiting payment'].includes(r.status))actions+=btn('Cancel request','cancel','secondary block');
 }else{
 if(r.status==='Submitted')actions+=btn('Start sourcing','source','block');
 if(['Submitted','Sourcing','Quotes ready'].includes(r.status))actions+=btn('+ Add supplier quotation','quote','block');
 if(r.status==='Funds held (demo)')actions+=btn('Record shipment','dispatch','block');
 if(r.status==='In transit')actions+=btn('Mark delivered','delivered','block');
 if(r.status==='Disputed')actions+=btn('Resolve by demo refund','refund','danger block');
 if(['Submitted','Sourcing','Quotes ready','Awaiting payment'].includes(r.status))actions+=btn('Cancel request','cancel','secondary block');
 }
 const link=safeUrl(r.link),trackLink=safeUrl(r.tracking?.url);
 return '<button class="btn ghost back" data-nav="requests">← All requests</button><div class="detail-head"><div class="row wrap"><span class="eyebrow muted">'+esc(r.id)+' · '+esc(r.category)+'</span>'+pill(r.status)+'</div><div class="detail-title"><h1>'+esc(r.title)+'</h1></div><p class="muted">Submitted '+date(r.created)+'</p></div><div class="split"><div class="stack"><div class="card"><h2>Request details</h2><p style="margin-top:10px;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.details)+'</p><dl class="detail-meta"><div><dt>Quantity</dt><dd>'+esc(r.quantity)+'</dd></div><div><dt>Budget</dt><dd>'+(r.budget?money(r.budget):'Not specified')+'</dd></div><div><dt>Delivery destination</dt><dd>'+esc(r.destination)+'</dd></div><div><dt>Required by</dt><dd>'+esc(r.deadline||'Flexible')+'</dd></div><div><dt>Service</dt><dd>'+esc(r.feeType)+'</dd></div>'+(link?'<div class="wide"><dt>Reference link</dt><dd><a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Open reference</a></dd></div>':'')+'</dl>'+(r.image&&/^data:image\/(png|jpeg|webp);base64,/.test(r.image)?'<img class="thumb" src="'+esc(r.image)+'" alt="Buyer reference image">':'')+'</div>'+
 (r.quotes.length?'<h2>Supplier quotations</h2>'+r.quotes.map((offer,i)=>'<div class="card"><div class="row top wrap"><h3>'+esc(offer.supplier)+'</h3><span class="pill '+(offer.id===r.selectedQuote?'green':'')+'">'+(offer.id===r.selectedQuote?'Accepted':'Option '+(i+1))+'</span></div><div class="quote-price">'+money(totals(r,offer).total)+'</div><p class="small muted">'+esc(offer.eta)+'</p><p class="small" style="margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(offer.notes)+'</p>'+priceBreakdown(r,offer)+(buyer&&r.status==='Quotes ready'?'<button class="btn block" data-approve="'+esc(offer.id)+'">Accept quotation</button>':'')+'</div>').join(''):'')+
 (r.payment?'<div class="card stack"><div class="row wrap"><h2>Demo payment record</h2><span class="pill blue">'+esc(r.payment.state)+'</span></div><strong style="font-size:23px">'+money(r.payment.total)+'</strong><p class="small muted">'+esc(r.payment.id)+' · No funds have been charged, held or transferred.</p>'+(q?priceBreakdown(r,q):'')+'</div>':'')+
 (r.tracking?'<div class="card stack"><h2>Shipment</h2><div><p class="muted small">Carrier</p><strong>'+esc(r.tracking.carrier)+'</strong></div><div><p class="muted small">Tracking reference</p><strong>'+esc(r.tracking.number)+'</strong></div>'+(r.tracking.eta?'<p>Expected: '+esc(r.tracking.eta)+'</p>':'')+(trackLink?'<a href="'+esc(trackLink)+'" target="_blank" rel="noopener noreferrer">Open carrier tracking</a>':'')+'</div>':'')+
 (r.dispute?'<div class="notice danger"><strong>Dispute reason:</strong> '+esc(r.dispute)+'</div>':'')+
 '<div class="card"><h2>Request messages</h2><div style="margin:12px 0">'+(r.messages.length?r.messages.map(m=>'<div class="message '+(m.actor==='Buyer'?'buyer':'')+'"><strong class="tiny">'+esc(m.actor)+' · '+date(m.at)+'</strong><div>'+esc(m.text)+'</div></div>').join(''):'<p class="muted small">No messages yet.</p>')+'</div><form data-form="message"><div class="field"><label for="msg">Message</label><textarea id="msg" name="message" maxlength="1500" required placeholder="Add a message to this request"></textarea></div><button class="btn secondary block" style="margin-top:9px">Send message</button></form></div></div><div class="stack">'+
 (actions?'<div class="card stack"><h2>Next actions</h2>'+actions+'</div>':'')+'<div class="card"><h2>Procurement progress</h2>'+timeline(r)+'</div><div class="card"><h2>Activity log</h2><div style="margin-top:12px">'+r.events.map(e=>'<div class="activity"><div class="strong small">'+esc(e.label)+'</div><div class="tiny muted">'+esc(e.actor)+' · '+date(e.at)+'</div></div>').join('')+'</div></div></div></div>';
}
function render(){chrome();$('#main').innerHTML=page==='home'?home():page==='requests'?requestsPage():page==='detail'?detail():page==='plans'?plansPage():page==='account'?account():page==='suppliers'?suppliersPage():page==='orders'?orders():home()}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000)}
function dialog(title,body){$('#dialogTitle').textContent=title;$('#modalBody').innerHTML=body;const m=$('#modal');if(!m.open)m.showModal()}
function close(){if($('#modal').open)$('#modal').close()}
const input=(name,label,attrs='',value='')=>'<div class="field"><label for="f-'+name+'">'+label+'</label><input id="f-'+name+'" name="'+name+'" '+attrs+' value="'+esc(value)+'"></div>';
const select=(name,label,values,chosen='',attrs='')=>'<div class="field"><label for="f-'+name+'">'+label+'</label><select id="f-'+name+'" name="'+name+'" '+attrs+'>'+values.map(v=>'<option value="'+esc(v)+'" '+(v===chosen?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div>';
const area=(name,label,attrs='',value='')=>'<div class="field full"><label for="f-'+name+'">'+label+'</label><textarea id="f-'+name+'" name="'+name+'" '+attrs+'>'+esc(value)+'</textarea></div>';
const form=(type,fields,caption='Save')=>'<form data-form="'+type+'"><div class="form-grid">'+fields+'</div><p class="form-error" role="alert"></p><div class="form-actions">'+btn('Cancel','close','secondary')+'<button type="submit" class="btn">'+caption+'</button></div></form>';
function newRequest(){
 const options=state.plan==='Pay as you go'?['One-time']:['Subscription','One-time'];
 dialog('New procurement request','<p class="notice" style="margin-bottom:15px">Describe a legal item or product. Please use fictional information in this prototype.</p>'+form('request',input('title','Item or product *','required maxlength="120" placeholder="e.g. 16-inch laptop"')+select('category','Category *',CATEGORIES)+input('quantity','Quantity *','required type="number" min="1" max="1000000" step="1"','1')+input('budget','Target budget (USD)','type="number" min="0" step=".01"','')+input('destination','Delivery destination *','required maxlength="150"',state.profile.destination)+input('deadline','Required by','type="date"')+area('details','Specifications & requirements *','required maxlength="2000" placeholder="Brand, model, condition, specifications…"')+input('link','Reference URL','type="url" maxlength="500" placeholder="https://"')+select('feeType','Procurement service',options)+ '<div class="field full"><label for="f-image">Reference image (optional)</label><input id="f-image" name="image" type="file" accept="image/png,image/jpeg,image/webp"><span class="hint">PNG, JPG or WebP, max 500 KB. Stored only in this browser.</span></div>','Submit request'));
}
function profileDialog(){const p=state.profile;dialog('Set up demo profile',form('profile',input('name','Full name *','required maxlength="80"',p.name)+input('email','Email *','required type="email" maxlength="100"',p.email)+select('type','Account type',['Individual','Business'],p.type)+input('company','Company name','maxlength="100"',p.company)+input('destination','Default delivery destination','maxlength="150"',p.destination),'Save profile'))}
function supplierDialog(id){const s=state.suppliers.find(x=>x.id===id)||{};dialog(id?'Edit supplier':'Add supplier',form('supplier', '<input type="hidden" name="id" value="'+esc(id||'')+'">'+input('name','Supplier name *','required maxlength="120"',s.name)+select('category','Category',CATEGORIES,s.category)+input('country','Country *','required maxlength="100"',s.country)+input('contact','Business contact (demo)','maxlength="150"',s.contact)+area('notes','Notes','maxlength="1000"',s.notes),'Save supplier'))}
function quoteDialog(r){dialog('Create supplier quotation','<p class="notice" style="margin-bottom:14px">All values are in USD. Quote the entire order, including all quantities. '+(r.feeType==='Subscription'?'This is a subscription request; no additional sourcing fee.':'The suggested one-time fee can be adjusted and explicitly agreed with the buyer.')+'</p>'+form('quote',input('supplier','Supplier name *','required maxlength="120" list="suppliers"')+'<datalist id="suppliers">'+state.suppliers.map(s=>'<option value="'+esc(s.name)+'"></option>').join('')+'</datalist>'+input('price','Total goods cost *','required type="number" min=".01" step=".01"')+input('shipping','Shipping / insurance','required type="number" min="0" step=".01"','0')+input('other','Other quoted costs','required type="number" min="0" step=".01"','0')+(r.feeType==='One-time'?input('fee','One-time procurement fee *','required type="number" min="0" step=".01"','0'):'<input type="hidden" name="fee" value="0">')+input('eta','Estimated delivery *','required maxlength="100" placeholder="e.g. 5–7 days"')+area('notes','Supplier terms / condition *','required maxlength="1500"')+(r.feeType==='One-time'?'<div class="field full"><button type="button" class="btn secondary" data-act="suggest-fee">Calculate suggested fee</button><span class="hint">Above $250,000, enter a negotiated fee manually.</span></div>':''),'Publish quotation'))}
function confirmAction(action,r,extra={}){
 const texts={
 source:['Start sourcing','Move this request to active sourcing.'],
 approve:['Accept quotation','Confirm your selected quotation. No payment is collected at this stage.'],
 pay:['Simulate protected payment','This is a test of the payment workflow. No real payment methods are requested and no money will move.'],
 delivered:['Mark as delivered','Record that the shipment has been reported delivered. Funds remain held in the simulation until the buyer confirms receipt.'],
 release:['Confirm receipt','Only confirm if the demo shipment is satisfactory. The simulated funds will be marked as released.'],
 refund:['Resolve dispute','Resolve this demo dispute by marking the simulated payment as refunded.'],
 cancel:['Cancel request','Cancel this unfunded procurement request.']
 };
 const [h,body]=texts[action];const q=r.quotes.find(x=>x.id===(extra.quoteId||r.selectedQuote));
 dialog(h,'<p class="notice '+(['pay','release','refund'].includes(action)?'warn':'')+'">'+body+'</p>'+(['pay','approve'].includes(action)&&q?'<div style="margin-top:14px">'+priceBreakdown(r,q)+'</div>':'')+form('confirm','<input type="hidden" name="action" value="'+action+'"><input type="hidden" name="quoteId" value="'+esc(extra.quoteId||'')+'">','Confirm'));
}
function current(){return state.requests.find(r=>r.id===selected)}
function finish(msg){save();close();render();toast(msg)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.nav){go(b.dataset.nav);return}
 if(b.dataset.open){openRequest(b.dataset.open);return}
 if(b.dataset.filter){filter=b.dataset.filter;render();return}
 if(b.dataset.plan){state.plan=b.dataset.plan;finish('Demo plan selected: '+state.plan);return}
 if(b.dataset.approve){confirmAction('approve',current(),{quoteId:b.dataset.approve});return}
 if(b.dataset.editSupplier){supplierDialog(b.dataset.editSupplier);return}
 const a=b.dataset.act;if(!a)return;
 if(a==='close'){close();return}if(a==='switch-role'){role=role==='buyer'?'admin':'buyer';close();go('home');toast(role==='buyer'?'Buyer workspace':'Admin workspace');return}
 if(a==='new'){newRequest();return}if(a==='profile'){profileDialog();return}if(a==='supplier'){supplierDialog();return}
 if(a==='reset'){dialog('Reset demo data','<p class="notice warn">This deletes any local changes and restores the sample requests.</p>'+form('reset','','Reset data'));return}
 if(a==='suggest-fee'){const value=Number($('#f-price').value),fee=feeFor(value);if(value<=0||!Number.isFinite(value)||fee===null){toast('Enter valid goods cost, or negotiate a fee above $250,000.');return}$('#f-fee').value=fee;return}
 const r=current();if(!r)return;
 if(a==='quote'){quoteDialog(r);return}
 if(a==='dispatch'){dialog('Record shipment',form('dispatch',input('carrier','Carrier *','required maxlength="120"')+input('number','Tracking reference *','required maxlength="120"')+input('eta','Expected delivery','type="date"')+input('url','Carrier tracking link','type="url" maxlength="500"'),'Record shipment'));return}
 if(a==='dispute'){dialog('Report a problem','<p class="notice warn">The demo payment will be frozen pending resolution.</p>'+form('dispute',area('reason','Reason for dispute *','required maxlength="1500"'),'Submit dispute'));return}
 if(['source','pay','delivered','release','refund','cancel'].includes(a))confirmAction(a,r);
});
document.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=requestResults()}});
document.addEventListener('submit',async e=>{
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();
 const submit=f.querySelector('button[type=submit],button:not([type])');if(submit)submit.disabled=true;
 const data=Object.fromEntries(new FormData(f));const kind=f.dataset.form;let r=current();
 try{
 if(kind==='request'){
  if(data.feeType==='Subscription'){const plan=PLANS.find(x=>x.name===state.plan);const count=state.requests.filter(x=>x.feeType==='Subscription'&&!['Completed','Cancelled'].includes(x.status)).length;if(!plan?.limit||count>=plan.limit)throw Error('Active subscription request limit reached. Choose one-time procurement or change your plan.')}
  const img=data.image;data.image='';if(img?.size){if(img.size>500000||!['image/png','image/jpeg','image/webp'].includes(img.type))throw Error('Choose a PNG, JPEG or WebP image smaller than 500 KB.');data.image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not read image.'));reader.readAsDataURL(img);});}
  if(data.link&&!safeUrl(data.link))throw Error('Please use an HTTP or HTTPS reference URL.');
  r=createRequest(data);state.requests.unshift(r);save();close();go('detail',r.id);toast('Request submitted');return;
 }
 if(kind==='profile'){state.profile={...state.profile,...data};finish('Demo profile saved');return}
 if(kind==='supplier'){const s=state.suppliers.find(x=>x.id===data.id);if(s)Object.assign(s,data);else state.suppliers.unshift({...data,id:uid()});finish('Supplier saved');return}
 if(kind==='reset'){state=seedState();save();close();go('home');toast('Demo data reset');return}
 if(!r)throw Error('Request not found.');
 if(kind==='quote'){for(const k of ['price','shipping','other','fee'])data[k]=Number(data[k]);addQuote(r,data);finish('Quotation published');return}
 if(kind==='message'){if(!data.message.trim())throw Error('Enter a message.');r.messages.push({text:data.message.trim(),actor:role==='buyer'?'Buyer':'Operations',at:now()});activity(r,'Message added',role==='buyer'?'Buyer':'Operations');finish('Message saved');return}
 if(kind==='dispatch'){if(data.url&&!safeUrl(data.url))throw Error('Use an HTTP or HTTPS tracking URL.');transition(r,'dispatch',data);finish('Shipment recorded');return}
 if(kind==='dispute'){transition(r,'dispute',data);finish('Demo funds frozen');return}
 if(kind==='confirm'){transition(r,data.action,{quoteId:data.quoteId,actor:role==='buyer'?'Buyer':'Operations'});finish('Request updated');return}
 }catch(err){const node=f.querySelector('.form-error');if(node)node.textContent=err.message;else toast(err.message)}
 finally{if(submit)submit.disabled=false}
});
$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))close()});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
save();render();
