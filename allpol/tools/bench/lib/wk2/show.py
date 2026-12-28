import sys
for f in sys.argv[1:]:
    print('==',f.split('/')[-1])
    try: t=open(f).read()
    except Exception: print('  not there'); continue
    rows=[]
    for l in t.splitlines():
        p=[x.strip() for x in l.split('│')]
        if len(p)>8 and p[1]!='(index)': rows.append(p[1:-1])
    for r in rows: print('  '+r[0].ljust(10),'score',r[1].rjust(5),'seat',r[2],'posts',r[3].rjust(3),'stand',r[4],'place',r[5].rjust(4),'first',r[6].rjust(3),'beatsA',r[7].rjust(3),'| lose seat',r[8].rjust(3),'nom',r[9].rjust(3),'post',r[10].rjust(3),'ctt',r[11].rjust(3),'fr',r[12].rjust(3),'people',r[13].rjust(4),'won/tried',r[16])
    print('  ',[l for l in t.splitlines() if 'asked' in l or 'games' in l or 'rror' in l])
