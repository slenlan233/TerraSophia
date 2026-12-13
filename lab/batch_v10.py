"""Serial, guarded local science. Explicit fresh labels, verifiable progress and bounded sessions."""
from pathlib import Path
import argparse,json,os,subprocess,sys,time,sqlite3,shutil,re

ROOT=Path(__file__).resolve().parent
def run():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('name',type=str)
    p.add_argument('--seeds',nargs='+',type=int,required=True)
    p.add_argument('--days',nargs='+',type=int,required=True,help='ascending absolute days')
    p.add_argument('--mode',choices=['nature','science','intensive'],default='science')
    p.add_argument('--size',choices=range(4),type=int,default=0)
    p.add_argument('--classic',action='store_true')
    p.add_argument('--nest',choices=[0,2,4,8,16],type=int,default=4)
    p.add_argument('--backend',choices=['js','wasm','simd'],default='js')
    p.add_argument('--cores',type=int,choices=range(1,9),default=4)
    p.add_argument('--threads',type=int,choices=range(1,9),default=2)
    p.add_argument('--seconds',type=int,default=300,help='total session wall budget')
    p.add_argument('--resume',action='store_true')
    p.add_argument('--export',action='store_true',help='portable backup at each reached milestone')
    p.add_argument('--execute',action='store_true',help='omit for dry run')
    a=p.parse_args()
    if not re.fullmatch(r'[a-z0-9_-]{1,22}',a.name) or len(set(a.seeds))!=len(a.seeds) or not 1<=len(a.seeds)<=12 or not all(1<=s<2**32 for s in a.seeds):
        p.error('invalid label or seeds')
    if a.days!=sorted(set(a.days)) or len(a.days)>24 or not 1<=a.days[0]<=a.days[-1]<=365000 or not 45<=a.seconds<=2400 or a.threads>a.cores:
        p.error('invalid time, threads or milestones')
    env=os.environ.copy()
    env.update(GRID_CORES=str(a.cores),GRID_PHYSICS=str(a.threads),GRID_BACKEND=a.backend,GRID_INTERVAL='30',GRID_NEST=str(a.nest),GRID_DIVERSE=str(int(not a.classic)),GRID_SIZE=str(a.size),GRID_COLD_MB='1024',GRID_JOB_MB='800')
    prefix='batch10_'+a.name
    plan=ROOT/(prefix+'.json')
    config={k:x for k,x in vars(a).items() if k not in ['seconds','resume','execute']}
    print(json.dumps(config),flush=True)
    if not a.execute:
        print('Dry run only. No file or job created.');return
    files={s:ROOT/('station10_'+prefix+'_'+str(s)+'.sqlite') for s in a.seeds}
    if os.name!='nt':p.error('Windows Job Object required')
    if a.resume:
        if not plan.is_file() or json.loads(plan.read_text(encoding='utf8'))!=config:p.error('wrong plan')
    else:
        if any(f.exists() for f in files.values()) or plan.exists():p.error('existing run; choose a new label or explicitly resume')
        with plan.open('x',encoding='utf8') as f:
            json.dump(config,f);f.flush();os.fsync(f.fileno())
    deadline=time.monotonic()+a.seconds
    log=ROOT/(prefix+'_'+str(time.time_ns())+'.jsonl')
    def record(**event):
        with log.open('a',encoding='utf8') as f:
            print(json.dumps(dict(t=time.time(),**event)),file=f,flush=True);os.fsync(f.fileno())
    def last(db):
        if not db.exists():return -1
        if db.is_symlink() or db.resolve().parent!=ROOT:raise ValueError('unexpected database path')
        c=sqlite3.connect(db.as_uri()+'?mode=ro',uri=True,timeout=2)
        try:return c.execute('SELECT day FROM heads ORDER BY seq DESC LIMIT 1').fetchone()[0]
        finally:c.close()
    def command(seed,to,kind):
        if shutil.disk_usage(ROOT).free<3*1024**3:raise SystemExit('Stopped before task, less than 3 GiB free')
        available=int(deadline-time.monotonic())-3
        if available<25:raise SystemExit('Session complete. Resume explicitly at the last generation.')
        env['GRID_TIMEOUT']=str(min(available,480))
        db=files[seed]
        label=prefix+'_'+str(seed)
        args=[sys.executable,'-B','guard_v10.py','station_v10.js',label,str(to),str(seed),a.mode,kind]
        record(stage='launch',cmd=args,limit=env['GRID_TIMEOUT'])
        code=subprocess.run(args,cwd=ROOT,env=env).returncode
        record(stage='exit',seed=seed,to=to,code=code)
        if code:raise SystemExit('Guard stopped or task failed. No automatic retry.')
        day=last(db)
        record(stage='commit',seed=seed,to=to,day=day)
        if day!=to:raise SystemExit('Earlier checkpoint. No automatic retry.')
    for to in a.days:
        for seed,db in files.items():
            current=last(db)
            if current>to:continue
            if current<to:command(seed,to,'run')
            if a.export and not any(ROOT.glob(db.name+'-D'+str(to)+'-*.gs10all')):command(seed,to,'export')
    record(stage='done')
    print(log.name)
if __name__=='__main__':run()
