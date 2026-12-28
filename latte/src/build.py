# 產生兩個版本：claude.html（放在 Claude 上的，同帳號自動配對）和 ../index.html（公開網站，QR code 配對）
import json
d=json.load(open('demos_full.json')); h=open('page.html').read()
def r(t,a,b):
    assert t.count(a)==1,(t.count(a),a[:60]); return t.replace(a,b)
def out(t,path):
    t=r(t,'/*CORE*/',open('core.js').read()+open('scene.js').read()); t=r(t,'/*DEMOS*/[]',json.dumps(d,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
    open(path,'w').write(t); print(path,len(t)//1024,'KB')
out(r(h,'支援的 Android 手機會用相機定位，高低、前後左右都跟著手走；其他手機只分高倒、低倒，慢慢推用拇指滑。','抬起、放下是高倒、低倒，慢慢往前推或後退用拇指滑。'),'claude.html')   # Claude 裡開不了相機定位
i=h.index('<meta name="claude:search"'); p=h[:i]+'<meta name="description" content="用按鈕或手機練習拉花：手機就是拉花缸，電腦或另一支手機是咖啡杯。">\n<meta property="og:title" content="拉花練習台">\n<meta property="og:description" content="手機就是拉花缸，傾斜就倒奶。掃 QR code 連上電腦，看著大畫面拉花。">'+h[h.index('>',i)+1:]
p=r(p,'（Claude App 和電腦都不行）。請用手機的 Chrome 或 Safari 開這一頁；按鈕模式不受影響。','。請用手機的 Chrome 或 Safari 直接開這一頁；在電腦上就按「連另一台」，用手機掃描。')
p=r(p,'兩台一起用：同一個 Claude 帳號在兩台都開這一頁，其中一支當拉花缸，另一台就會變成咖啡杯。','兩台一起用：按「連另一台」，用手機掃 QR code。')
p=r(p,'等拉花缸：另一支手機開這一頁，按「用手機當拉花缸」。','等拉花缸：在另一支手機按「用手機當拉花缸」。還沒連線就先按「連另一台」。')
p=r(p,'</details>\n</footer>','</details>\n  <button id="link">連另一台</button>\n</footer>')
p=r(p,'<script>\n/*CORE*/',open('link.html').read()+'<script>\n/*CORE*/')
assert 'Claude' not in p.split('<script>')[0]
out(p,'../index.html')
