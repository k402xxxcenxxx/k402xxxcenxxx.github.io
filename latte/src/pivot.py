# 讀除錯檔：原地傾斜那段，找出手機上哪一點其實沒動（手的支點），以及缸嘴相對鏡頭在哪
import sys,csv,numpy as np
L=[l for l in open(sys.argv[1]) if not l.startswith('#')]; R=[{k:float(v) if v else np.nan for k,v in r.items()} for r in csv.DictReader(L)]
S=[r for r in R if r['step']==2 and r['ok']==1]
def rot(r):
    x,y,z,w=(r[k] for k in('qx','qy','qz','qw')); return np.array([[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],[2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]])
P=np.array([[r['x'],r['y'],r['z']] for r in S]); M=np.array([rot(r) for r in S])
A=np.concatenate([np.hstack([m,-np.eye(3)]) for m in M]); c,res,_,_=np.linalg.lstsq(A,-P.reshape(-1),rcond=None)
q=P+np.einsum('nij,j->ni',M,c[:3]); print('支點相對鏡頭（右,上,後 mm）',c[:3].round(),'剩餘抖動 mm',q.std(0).round(1),'傾斜範圍',min(r['lean'] for r in S),max(r['lean'] for r in S))
