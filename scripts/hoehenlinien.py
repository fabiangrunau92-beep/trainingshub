# erzeugt die Höhenlinien (kachelbar) per Marching Squares
import math,random
W,H,S=360,540,9
random.seed(11)
hs=[(random.random()*W,random.random()*H,random.uniform(45,95),random.uniform(-.7,1.3)) for _ in range(13)]
def f(x,y):
    v=0
    for a,b,r,k in hs:
        dx=min(abs(x-a),W-abs(x-a)); dy=min(abs(y-b),H-abs(y-b))
        v+=k*math.exp(-(dx*dx+dy*dy)/(2*r*r))
    return v
nx,ny=W//S,H//S
g=[[f((i%nx)*S,(j%ny)*S) for i in range(nx+1)] for j in range(ny+1)]
def lines(lv):
    seg=[]
    for j in range(ny):
        for i in range(nx):
            p=[(i,j,g[j][i]),(i+1,j,g[j][i+1]),(i+1,j+1,g[j+1][i+1]),(i,j+1,g[j+1][i])]
            c=[]
            for a,b in ((0,1),(1,2),(3,2),(0,3)):
                A,B=p[a],p[b]
                if (A[2]>lv)!=(B[2]>lv):
                    t=(lv-A[2])/(B[2]-A[2]); c.append((round((A[0]+t*(B[0]-A[0]))*S,1),round((A[1]+t*(B[1]-A[1]))*S,1)))
            if len(c)==2: seg.append((c[0],c[1]))
            elif len(c)==4: seg+= [(c[0],c[1]),(c[2],c[3])]
    adj={}
    for k,(a,b) in enumerate(seg):
        adj.setdefault(a,[]).append(k); adj.setdefault(b,[]).append(k)
    used=set(); out=[]
    def walk(s):
        pts=[s]; cur=s
        while True:
            n=[k for k in adj[cur] if k not in used]
            if not n: return pts
            used.add(n[0]); a,b=seg[n[0]]; cur=b if a==cur else a; pts.append(cur)
    for s in [p for p in adj if len(adj[p])==1]+list(adj):
        if any(k not in used for k in adj[s]): out.append(walk(s))
    d=''
    q=lambda p:'%g %g'%p
    for p in out:
        if len(p)<4: continue
        m=lambda a,b:(round((a[0]+b[0])/2,1),round((a[1]+b[1])/2,1))
        if p[0]==p[-1]:
            d+='M'+q(m(p[0],p[1])); 
            for a,b in zip(p[1:],p[2:]+[p[1]]): d+='Q'+q(a)+' '+q(m(a,b))
            d+='Z'
        else:
            d+='M'+q(p[0])
            for a,b in zip(p[1:-1],p[2:]): d+='Q'+q(a)+' '+q(m(a,b))
            d+='L'+q(p[-1])
    return d
lv=[-.75+.13*i for i in range(22)]
thin=''.join(lines(l) for i,l in enumerate(lv) if i%5); fat=''.join(lines(l) for i,l in enumerate(lv) if i%5==0)
import sys
open(sys.argv[1],'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" stroke="#9FC59A"><path stroke-opacity=".13" stroke-width=".8" d="{thin}"/><path stroke-opacity=".26" stroke-width="1.1" d="{fat}"/></svg>')
