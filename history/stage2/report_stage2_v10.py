"""Summarise saved, real samples. Read-only with respect to all original runs."""
from pathlib import Path
import json, sys, sqlite3, time
root=Path(__file__).resolve().parent
def read(name):
    return json.loads((root/name).read_text(encoding='utf8'))
def peaks(items):
    return {'maxRSSMiB':max(x['rss'] for x in items)/2**20,
            'maxHeapMiB':max(x['heap'] for x in items)/2**20}
def overview(rows,mean,n):
    total=sum(x['days'][n] for x in rows)
    return {'n':total,'meanMs':sum(x['days'][n]*x['days'][mean] for x in rows)/total,
            'worstBlockP95Ms':max(x['days']['p95'] for x in rows),
            'worstBlockP99Ms':max(x['days']['p99'] for x in rows),**peaks(rows)}
def aggregate():
    report={'runtime':{},'guard':{},'desktop':{}}
    for file in sorted(root.glob('monitor_v10_*.jsonl')):
        entries=[json.loads(s) for s in file.read_text().splitlines()]
        vals=[x for x in entries if 'availableMiB' in x]
        if not vals:continue
        report['guard'][file.name]={'program':entries[0]['program'],'config':entries[0]['args'],
            'capMiB':entries[0]['hardMiB'],'maxPeakMiB':max([x.get('peakMiB',x.get('peakJobMiB',0)) for x in entries]),
            'minAvailableMiB':min(x['availableMiB'] for x in vals),
            'minCommitMiB':min(x['commitMarginMiB'] for x in vals),
            'exit':entries[-1].get('exit'),'tripped':any(x.get('terminated') for x in entries)}
    for file in sorted(root.glob('interact_v10_*.json')):
        x=read(file)
        stages=[{k:s.get(k) for k in ('d','hash','start','end','restored','archive','graph','parents')}|
                {'drag':{k:v for k,v in s.get('drag',{}).items() if k!='latency'},'panels':len(s.get('panels',[]))} for s in x['stages']]
        report['desktop'][file.name]={'edge':x.get('edge'),'passed':x.get('success',False),'stages':stages}
    baseline=root/'station10_trial2.sqlite'
    if baseline.exists():
        db=sqlite3.connect(baseline.as_uri()+'?mode=ro',uri=True)
        samples=[json.loads(row[0]) for row in db.execute('select log from samples order by seq')]
        db.close()
    else:
        samples=read('samples_v10_trial2.json')
    if not (root/'samples_v10_trial2.json').exists():
        (root/'samples_v10_trial2.json').write_text(json.dumps(samples,indent=1),encoding='utf8')
    for l,h in [(0,365),(365,485)]:
        rows=[x for x in samples if l<x['day']<=h]
        report['runtime']['station'+str(h)]={**overview(rows,'mean','count'),
            'spent':rows[-1]['spent'],'hotBytes':rows[-1]['hotBytes'],'coldBytes':rows[-1]['chainBytes'],
            'maxError':{k:max(x['ledger'][k]['abs'] for x in rows) for k in rows[0]['ledger']}}
    decade=read('run10_247159_stage2/results.json')
    report['errors']=decade['errors']
    report['engine']=decade['code']
    report['latest']=decade['history'][-1]['day']
    for y in range(1,11):
        if report['latest']<y*365:break
        rows=[x for x in decade['history'] if (y-1)*365<x['day']<=y*365]
        end=rows[-1]
        report['runtime'][str(y)]={**overview(rows,'avg','n'),
            **{k:end[k] for k in ('papers','active','groups','spent','paths','forecasts')}}
        assert report['runtime'][str(y)]['n']==365
    return report
if __name__=='__main__':
    out=aggregate()
    name='summary_v10_'+str(time.time_ns())+'.json'
    with (root/name).open('x',encoding='utf8') as f:json.dump(out,f,indent=2,ensure_ascii=False)
    print(name,out['latest'],out['errors'])
    for k,v in out['runtime'].items():print(k,round(v['meanMs'],2),round(v['maxRSSMiB'],1),v.get('active'),v.get('groups'))
