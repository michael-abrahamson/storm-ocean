"""Shows which board files are new or changed against a saved list of the online files. Use: python publish_list.py list.txt"""
import json,sys,os,re,hashlib
O=os.path.dirname(os.path.abspath(__file__))+"/board"
raw=open(sys.argv[1],encoding="utf-8").read();on={f["path"]:f.get("sha256") for f in json.JSONDecoder().raw_decode(raw[raw.index("{"):])[0]["files"]}
P=open(O+"/index.html",encoding="utf-8").read()
new=[];missing=[]
for d,_,fs in os.walk(O):
    for f in fs:
        p=os.path.relpath(d+"/"+f,O).replace("\\","/")
        if on.get(p)!=hashlib.sha256(open(O+"/"+p,"rb").read()).hexdigest() and (p in P or p=="s4/photos1.js" or p=="index.html" or p in on): new.append(p)
for r in set(re.findall(r'(?:src|data-src)="([^":#]+)"',P)):
    if not os.path.exists(O+"/"+r): missing.append(r)
drop=[p for p in on if p.startswith("p/") and "photos1.js" in P]
new=[p for p in new if not p.startswith("p/")]
new.sort(key=lambda p:p=="index.html")
print("remove",json.dumps(drop));print("after",len(set(on)-set(drop)|set(new)));print(len(on),"online",len(new),"to send","missing locally:",missing);print(json.dumps([{"as":p,"path":(O+"/"+p).replace("\\","/")} for p in new]))
