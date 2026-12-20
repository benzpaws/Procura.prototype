// Paste into Extensions > Apps Script of a PRIVATE Google Sheet.
// Script Properties: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, MAIL_WORKER_SECRET, SPREADSHEET_ID.
// No service-role key. No public web-app deployment. Runs as the spreadsheet owner.
const RECIPIENT = 'brandwisepro@gmail.com';
const HEADERS = ['Request ID','Submitted','Buyer','Email','Account type','Item','Category','Quantity','Budget USD','Destination','Required by','Service','Specifications','Reference URL','Email status','Email sent at'];
function settings_(){
 const p=PropertiesService.getScriptProperties();
 const x={url:p.getProperty('SUPABASE_URL'),key:p.getProperty('SUPABASE_PUBLISHABLE_KEY'),secret:p.getProperty('MAIL_WORKER_SECRET'),sheet:p.getProperty('SPREADSHEET_ID')};
 if(!x.url||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(x.url)||!x.key||!x.secret||x.secret.length<32||!x.sheet)throw new Error('Missing or invalid Script Properties.');
 if(x.key.indexOf('sb_secret_')===0)throw new Error('Use a publishable key only.');
 if(x.key.indexOf('ey')===0){const text=Utilities.newBlob(Utilities.base64DecodeWebSafe(x.key.split('.')[1])).getDataAsString();if(JSON.parse(text).role!=='anon')throw new Error('Only the public anon key is allowed.');}
 x.url=x.url.replace(/\/$/,'');return x;
}
function rpc_(c,n,p){
 const headers={apikey:c.key};if(c.key.indexOf('ey')===0)headers.Authorization='Bearer '+c.key;
 const rsp=UrlFetchApp.fetch(c.url+'/rest/v1/rpc/procura_'+n,{method:'post',contentType:'application/json',headers:headers,payload:JSON.stringify(p),muteHttpExceptions:true});
 const code=rsp.getResponseCode();if(code<200||code>=300)throw new Error('Supabase '+n+' failed (HTTP '+code+'). Check setup and function permissions.');
 const txt=rsp.getContentText();return txt?JSON.parse(txt):null;
}
// Prevent formula injection from user-supplied cells.
function cell_(v){if(typeof v==='number')return v;const s=String(v==null?'':v);return /^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s;}
function rowsheet_(c){
 const book=SpreadsheetApp.openById(c.sheet);
 let sheet=book.getSheetByName('Procurement requests');if(!sheet)sheet=book.insertSheet('Procurement requests');
 if(sheet.getLastRow()===0){sheet.appendRow(HEADERS);sheet.setFrozenRows(1);sheet.getRange(1,1,1,HEADERS.length).setFontWeight('bold');}
 return sheet;
}
function rowFor_(sheet,id){
 const last=sheet.getLastRow();if(last<2)return 0;
 const hit=sheet.getRange(2,1,last-1,1).createTextFinder(id).matchEntireCell(true).findNext();return hit?hit.getRow():0;
}
function pollProcuraRequests(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{
  const c=settings_(),sheet=rowsheet_(c);
  const jobs=rpc_(c,'claim_mail',{p_secret:c.secret})||[];
  for(const job of jobs){
   const r=job.payload;let ok=false,err='';
   try{
    let row=rowFor_(sheet,job.request_id);
    if(!row){
     const vals=[job.request_id,r.created,r.buyerName,r.buyerEmail,r.buyerType,r.title,r.category,r.quantity,r.budget,r.destination,r.deadline,r.feeType,r.details,r.link,'Pending email',''].map(cell_);
     sheet.appendRow(vals);row=sheet.getLastRow();
    }
    // If an earlier email was sent and recorded but the acknowledgement failed,
    // do not send it a second time.
    if(String(sheet.getRange(row,15).getValue())!=='Sent'){
     if(MailApp.getRemainingDailyQuota()<1)throw new Error('Daily Google mail quota exhausted. Try again later.');
     const body=['A new procurement request has been submitted.','Request: '+job.request_id,'Buyer: '+r.buyerName+' ('+r.buyerEmail+')','Account: '+r.buyerType,'Item: '+r.title,'Category: '+r.category,'Quantity: '+r.quantity,'Budget USD: '+r.budget,'Destination: '+r.destination,'Required by: '+(r.deadline||'Flexible'),'Service: '+r.feeType,'Specifications: '+r.details,'Reference URL: '+(r.link||'None'),'','Review it in your private dashboard: https://benzpaws.github.io/Procura.prototype/admin.html'].join('\n');
     MailApp.sendEmail({to:RECIPIENT,subject:'Procura — new request '+job.request_id,body:body,name:'Procura Notifications'});
     sheet.getRange(row,15,1,2).setValues([['Sent',new Date()]]);
     SpreadsheetApp.flush();
    }
    ok=true;
   }catch(e){err=String(e.message||'Email processing failed').slice(0,500);}
   try{rpc_(c,'finish_mail',{p_secret:c.secret,p_id:job.request_id,p_lease:job.lease,p_success:ok,p_error:err});}catch(e){console.error('Notification acknowledgement failed for '+job.request_id+'; the job lease permits retry.');}
  }
 }finally{lock.releaseLock();}
}
function installProcuraTrigger(){
 settings_(); // Validate configuration before scheduling.
 rowsheet_(settings_());
 for(const t of ScriptApp.getProjectTriggers())if(t.getHandlerFunction()==='pollProcuraRequests')ScriptApp.deleteTrigger(t);
 ScriptApp.newTrigger('pollProcuraRequests').timeBased().everyMinutes(5).create();
}
