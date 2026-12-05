window.leagueLogoInput='<label>League logo (optional)<input type="file" data-league-logo accept="image/png,image/jpeg,image/webp"></label>';
window.readLeagueLogo=async file=>{
  if(!file)return undefined;
  if(file.size>3*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP logo up to 3 MB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Could not open that image.'));
    reader.readAsDataURL(file);
  });
};
window.uploadVenuePhoto=async(fieldId,file)=>{
  const body=new FormData();body.set('fieldId',fieldId);body.set('file',file);
  const response=await fetch('/api/fields/flyer',{method:'POST',credentials:'same-origin',body});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Could not upload the image.');
  return result.data.id;
};
