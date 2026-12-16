# small exact-replace helper: sub.py file <<< json [[old,new],...]
import io,sys,json
p=sys.argv[1]; s=io.open(p,encoding='utf8').read()
for a,b in json.load(sys.stdin):
    if s.count(a)!=1: print('!!',s.count(a),a[:90]); sys.exit(1)
    s=s.replace(a,b)
io.open(p,'w',encoding='utf8',newline='\n').write(s)
