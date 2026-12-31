import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
const read=path=>readFileSync(join('dist',path))
const data=(mime,path)=>'data:'+mime+';base64,'+read(path).toString('base64')
const source=read('index.html').toString()
const styles=source.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)
const module=source.match(/<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/)
const css=read(styles[1]).toString().replace(/url\((\/assets\/[^)]+\.woff2?)\)/g,
  (_,path)=>"url("+data(path.endsWith("2")?"font/woff2":"font/woff",path)+')')
const script=read(module[1]).toString()
  .replace(/\/[^\s\"']{1,160}\.mp3/g,path=>data('audio/mpeg',path))
  .replaceAll('/trailer.mp4',data('video/mp4','trailer.mp4'))
  .replaceAll('/game.wasm',data('application/wasm','game.wasm'))
  .replace(/<\/script/gi,'<\\/script')
const page=source.replace(styles[0],()=>'<style>'+css+'</style>')
  .replaceAll('/mark.svg',data('image/svg+xml','mark.svg'))
const html=page.replace(module[0],()=>'<script type="module">'+script+'</script>')
const credits=['three','lucide','@fontsource/barlow-condensed','@fontsource/space-grotesk']
  .map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8'))
credits.push('Blood / Bloodshot\n'+readFileSync('engine/LICENSE.bloodshot','utf8'))
mkdirSync('release',{recursive:true})
// Fail the build instead of shipping an entry point that needs a local server.
const trackCount=readdirSync('public').filter(n=>n.endsWith('.mp3')).length
if (/<script[^>]+src=|(?:href|src)="(?!data:)|url\(\/|\/game\.wasm|\/mark\.svg|\/src\/main\.js|location\.replace/i.test(page.replace(module[0], ""))
    || !html.includes('data:application/wasm;base64,') || !html.includes('data:video/mp4;base64,')
    || html.split('data:audio/mpeg;base64,').length-1!==trackCount) {
  throw Error('Offline-Build enthält externe Verweise oder fehlende Spieldaten.')
}
writeFileSync('release/Aphelion-Offline.html',html+'\n<!--\n'+credits.join('\n').replaceAll('--','- -')+'-->\n')

for (const path of ['index.html','dist/index.html','release/index.html']) {
  copyFileSync('release/Aphelion-Offline.html',path)
}
