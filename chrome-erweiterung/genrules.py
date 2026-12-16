import json,sys
src,dst=sys.argv[1],sys.argv[2]
sb=[l.strip() for l in open(f'{src}/sb.txt') if l.strip()]
allv=[l.strip() for l in open(f'{src}/all.txt') if l.strip()]
sbset=set(sb)
def has_parent(d,s):
    p=d.split('.'); return any('.'.join(p[i:]) in s for i in range(1,len(p)-1))
ext=[d for d in allv if d not in sbset and not has_parent(d,sbset)]
SUB=["sub_frame","image","media","script","stylesheet","xmlhttprequest","object","font","websocket","other"]
def rules(domains,start,chunk=5000):
    r=[];i=start
    for k in range(0,len(domains),chunk):
        c=domains[k:k+chunk]
        r.append({"id":i,"priority":1,"action":{"type":"redirect","redirect":{"extensionPath":"/blocked.html"}},"condition":{"requestDomains":c,"resourceTypes":["main_frame"]+SUB}});i+=1
    return r
json.dump(rules(sb,1),open(f'{dst}/domains.json','w'),separators=(',',':'))
json.dump(rules(ext,1),open(f'{dst}/domains_extended.json','w'),separators=(',',':'))
print(len(sb),len(ext))
kw="porn|hentai|xxx|nsfw|xvideo|xhamster|redtube|youporn|camgirl|livejasmin|chaturbate|stripchat|bongacams|erotik|erotic|fetish|bdsm|onlyfans|fansly|seitensprung|sexkontakt|sexdate|swinger|escort"
K=[{"id":1,"priority":1,"action":{"type":"redirect","redirect":{"extensionPath":"/blocked.html"}},
    "condition":{"regexFilter":"^https?://[^/?#]*("+kw+")[^/?#]*([/?#:]|$)","isUrlFilterCaseSensitive":False,"resourceTypes":["main_frame"]}},
   {"id":2,"priority":1,"action":{"type":"block"},
    "condition":{"regexFilter":"^https?://[^/?#]*("+kw+")[^/?#]*([/?#:]|$)","isUrlFilterCaseSensitive":False,"resourceTypes":SUB}}]
json.dump(K,open(f'{dst}/keywords.json','w'),indent=1)
G=["google.com","google.ch","google.de","google.at","google.fr","google.it","google.li","google.co.uk","google.nl","google.es","google.be","google.pt","google.pl"]
def qp(key,val): return {"type":"redirect","redirect":{"transform":{"queryTransform":{"addOrReplaceParams":[{"key":key,"value":val}]}}}}
S=[
 {"id":1,"priority":1,"action":qp("safe","active"),"condition":{"requestDomains":G,"urlFilter":"/search?","resourceTypes":["main_frame","sub_frame","xmlhttprequest"]}},
 {"id":2,"priority":1,"action":qp("safe","active"),"condition":{"requestDomains":G,"urlFilter":"/images?","resourceTypes":["main_frame","sub_frame"]}},
 {"id":3,"priority":1,"action":qp("adlt","strict"),"condition":{"requestDomains":["bing.com"],"urlFilter":"/search?","resourceTypes":["main_frame","sub_frame","xmlhttprequest"]}},
 {"id":4,"priority":1,"action":qp("kp","1"),"condition":{"requestDomains":["duckduckgo.com"],"urlFilter":"q=","resourceTypes":["main_frame","sub_frame"]}},
 {"id":5,"priority":1,"action":qp("vm","r"),"condition":{"requestDomains":["search.yahoo.com"],"urlFilter":"p=","resourceTypes":["main_frame"]}},
 {"id":6,"priority":1,"action":{"type":"modifyHeaders","requestHeaders":[{"header":"YouTube-Restrict","operation":"set","value":"Strict"}]},
  "condition":{"requestDomains":["youtube.com","youtube-nocookie.com","youtubei.googleapis.com","youtube.googleapis.com"],"resourceTypes":["main_frame","sub_frame","xmlhttprequest","other"]}},
 {"id":7,"priority":1,"action":qp("safesearch","strict"),"condition":{"requestDomains":["ecosia.org"],"urlFilter":"q=","resourceTypes":["main_frame"]}}
]
json.dump(S,open(f'{dst}/safesearch.json','w'),indent=1)
