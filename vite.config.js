import {defineConfig} from 'vite'
import {readdirSync} from 'node:fs'

const tracks=readdirSync('public').filter(n=>n.endsWith('.mp3'))
  .map(file=>{
    const title=file.slice(0,-4).replace(/-(\d+)$/,(_,n)=>' ('+(n-1)+')')
      .replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
    return {title,url:'/'+file}
  }).sort((a,b)=>a.title.localeCompare(b.title,'en',{numeric:true}))

export default defineConfig({
  root: 'src',
  publicDir: '../public',
  plugins: [{
    name: 'aphelion-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replaceAll('data-logo', 'src="/mark.svg"')
          .replace('<script>location.replace("../index.html")</script>',  '<link rel="icon" href="/mark.svg">')
          .replace('<!-- app-entry -->', '<script type="module" src="/main.js"></script>')
      }
    }
  }],
  define:{__TRACKS__: JSON.stringify(tracks)},
  build:{target:'es2022',outDir:'../dist',emptyOutDir:true}
})
