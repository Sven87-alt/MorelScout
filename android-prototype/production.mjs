import sharp from "sharp";
import { readFile,writeFile,readdir,mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".",import.meta.url)));
async function change(file,pattern,value){
 const s=await readFile(file,'utf8');
 if(!pattern.test(s)) throw Error(file+' '+pattern);
 await writeFile(file,s.replace(pattern,value));
}
const main='android/app/src/main/',r=main+'res/';
await change('android/variables.gradle',/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24');
await change('android/variables.gradle',/((?:target|compile)SdkVersion\s*=\s*)\d+/g,(_,p)=>p+'36');
await change('android/app/build.gradle',/versionCode\s+\d+/, 'versionCode 5');
await change('android/app/build.gradle',/versionName\s+"[^"]+"/, 'versionName "0.9.0"');
await change('android/app/build.gradle',/buildTypes\s*\{/, 'buildTypes {\n        debug { applicationIdSuffix ".test" }');
const logo=await readFile('morelscout.png');
const bg='#18261A';
for(const [d,scale] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})){
 const dir=r+'mipmap-'+d+'/';
 await mkdir(dir,{recursive:true});
 const legacy=await sharp(logo).resize(48*scale,48*scale,{fit:'contain',background:'#00000000'}).png().toBuffer();
 for(const suffix of ['','_round']) await writeFile(dir+'ic_launcher'+suffix+'.png',legacy);
 await sharp(logo).resize(64*scale,64*scale).extend({top:22*scale,bottom:22*scale,left:22*scale,right:22*scale,background:'#00000000'}).png().toFile(dir+'ic_launcher_foreground.png');
}
for(const suffix of ['','_round']) await writeFile(r+'mipmap-anydpi-v26/ic_launcher'+suffix+'.xml','<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ms_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>');
await writeFile(r+'values/ms_colors.xml','<resources><color name="ms_background">'+bg+'</color></resources>');
for(const dir of await readdir(r)){
 if(!dir.startsWith('drawable')) continue;
 if((await readdir(r+dir)).includes('splash.png')){
 const f=r+dir+'/splash.png';
 const {width,height}=await sharp(f).metadata();
 const size=Math.round(Math.min(width,height)*0.32);
 const image=await sharp(logo).resize(size,size).png().toBuffer();
 await sharp({create:{width,height,channels:4,background:bg}}).composite([{input:image,gravity:'center'}]).png().toFile(f);
 }
}
await change(r+'values/styles.xml',/(<style name="AppTheme.NoActionBarLaunch"[^>]*>)/,'$1\n        <item name="windowSplashScreenBackground">@color/ms_background</item>\n        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>');
