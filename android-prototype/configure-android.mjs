import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('./android/app/src/main/AndroidManifest.xml',import.meta.url);
let xml=await readFile(file,'utf8');
if(!xml.includes('com.google.android.gms.ads.APPLICATION_ID')){
 if(!xml.includes('</application>')) throw Error('Android manifest application missing');
 xml=xml.replace('</application>','<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="ca-app-pub-3940256099942544~3347511713" />\n    </application>');
}
for(const permission of ['android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION']){
 if(!xml.includes('android:name="'+permission+'"')){
  if(!xml.includes('</manifest>')) throw Error('Android manifest missing closing tag');
  xml=xml.replace('</manifest>','    <uses-permission android:name="'+permission+'" />\n</manifest>');
 }
}
await writeFile(file,xml);

await import('./production.mjs');
