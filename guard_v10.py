import sys, ctypes, json, win32event, winerror
import win32job as j,win32api,psutil,subprocess,os,time
M=1048576
class Perf(ctypes.Structure):
    _fields_=[('cb',ctypes.c_ulong)]+[(n,ctypes.c_size_t) for n in 'total limit peak physical free cache kernel paged nonpaged page'.split()]+[(n,ctypes.c_ulong) for n in ('handles','processes','threads')]
def headroom():
    v=Perf()
    if not ctypes.windll.psapi.GetPerformanceInfo(ctypes.byref(v),ctypes.sizeof(v)):
        raise OSError('Cannot measure system commit headroom')
    return (v.limit-v.total)*v.page//M
if len(sys.argv)<2 or sys.argv[1] not in ['test_cpu_v10.js','test_atlas_v10.js','test_recall_v10.js','test_validation_v10.js','test_method3_v10.js','test_evolution_v10.js','test_compass_v10.js','test_frozen_v10.js','export_decade_v10.js','station_v10.js','test_station_v10.js','test_ecosystem_v10.js','test_cycle_v10.js','test_field_v10.js','test_learning_v10.js','test_interact_v10.js','test_decade_v10.js','decade_v10.js','test_browser_v10.js','test_recovery_v10.js','test_pulse_v10.js','test_v10.js','evaluate_v10.js','bench_v10.js','test_compute_v10.js','test_operator_v10.js','test_inversion_v10.js','test_theory_v10.js','test_schedule_v10.js']:
    sys.exit('Unsupported test entry')
small = sys.argv[1] in {'test_v10.js','test_ecosystem_v10.js','test_cycle_v10.js','test_field_v10.js','test_learning_v10.js','test_operator_v10.js','test_theory_v10.js','test_inversion_v10.js','test_schedule_v10.js'}
hard,soft,minimum,heap = (512,400,3700,192) if small else (2048,1740,3350,480)
if sys.argv[1] in ('test_cpu_v10.js','test_recall_v10.js','test_method3_v10.js','test_compass_v10.js','test_validation_v10.js','test_evolution_v10.js','test_frozen_v10.js'):
    hard,soft,minimum,heap=928,820,3450,288
# A sequential checkpoint reader. Narrow the commitment for the separate age panel.
if sys.argv[1:3]==['test_method3_v10.js','ages'] or sys.argv[1]=='test_frozen_v10.js':
    hard,soft=768,660
if sys.argv[1]=='test_atlas_v10.js':
    hard,soft,minimum,heap=1296,1160,3350,160
if sys.argv[1]=='test_compute_v10.js':
    hard,soft,minimum,heap=1024,870,3550,128
if sys.argv[1]=='test_browser_v10.js':
    hard,soft,minimum,heap=1216,1100,3350,160
if sys.argv[1]=='test_pulse_v10.js':
    hard,soft,minimum,heap=920,830,3350,128
station=sys.argv[1]=='station_v10.js'
if station or sys.argv[1] in ('export_decade_v10.js','test_station_v10.js','test_decade_v10.js','decade_v10.js'):
    hard=int(os.environ.get('GRID_JOB_MB','888'))
    if not 640<=hard<=1536: sys.exit('GRID_JOB_MB must be 640..1536')
    soft,minimum,heap=int(hard*.84),3400,min(384,hard//3)
if sys.argv[1]=='test_interact_v10.js':
    hard,soft,minimum,heap=1312,1180,3350,160
mutex=win32event.CreateMutex(None,True,r'Local\GridScientistV10AuditSingle')
if win32api.GetLastError()==winerror.ERROR_ALREADY_EXISTS:
    sys.exit('A guarded job already owns this session')
if headroom()<3072+hard:sys.exit('System commit margin too low')
if psutil.virtual_memory().available <= (minimum+hard if hard<2048 else 4800)*M:
    sys.exit('Not enough headroom to start the bounded test')
timeout=int(os.environ.get('GRID_TIMEOUT','2400'))
if not 1<=timeout<=2400:
    sys.exit('Require timeout in 1..2400 seconds')
own=psutil.Process()
cores=int(os.environ.get('GRID_CORES','2' if small or station else '4'))
limit=min(8,max(1,len(own.cpu_affinity())-2)) if sys.argv[1] in ('test_cpu_v10.js','station_v10.js','test_atlas_v10.js') else 4
if not 1<=cores<=limit: sys.exit('GRID_CORES out of range 1..'+str(limit))
os.environ['GRID_CPU_LIMIT']=str(min(limit,cores))
own.cpu_affinity(own.cpu_affinity()[:min(2 if small else limit,cores)])
own.nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
h=j.CreateJobObject(None,'GridScienceAudit'+str(os.getpid()))
k=j.JobObjectExtendedLimitInformation
state=j.QueryInformationJobObject(h,k)
state['BasicLimitInformation']['LimitFlags']=j.JOB_OBJECT_LIMIT_JOB_MEMORY | j.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
state['JobMemoryLimit']=hard*M
j.SetInformationJobObject(h,k,state)
j.AssignProcessToJobObject(h,win32api.GetCurrentProcess())
print('LimitMiB', j.QueryInformationJobObject(h,k)['JobMemoryLimit']//M,flush=True)
begin=time.monotonic()
log=None
if station or sys.argv[1] in ('test_cpu_v10.js','test_atlas_v10.js','test_recall_v10.js','test_evolution_v10.js','test_method3_v10.js','test_compass_v10.js','test_validation_v10.js','test_frozen_v10.js','export_decade_v10.js','test_station_v10.js','test_decade_v10.js','test_interact_v10.js','decade_v10.js'):
    log=open('monitor_v10_'+str(time.time_ns())+'.jsonl','x',encoding='utf8')
    print('Telemetry',log.name,flush=True)
    def emit(**row):
        log.write(json.dumps(row)+'\n')
        log.flush()
    emit(program=sys.argv[1],args=sys.argv[2:],minAvailableMiB=minimum,hardMiB=hard,softMiB=soft,limitSeconds=timeout,cores=own.cpu_affinity())
os.environ['GRID_GUARD_PID']=str(os.getpid())
p=subprocess.Popen(['node','--max-old-space-size='+str(heap),'--expose-gc',*sys.argv[1:]],stdin=subprocess.PIPE if station or sys.argv[1]=='decade_v10.js' else subprocess.DEVNULL)
grace=False
high=0
t=0
while p.poll() is None:
    elapsed=time.monotonic()-begin
    peak=j.QueryInformationJobObject(h,k)['PeakJobMemoryUsed']//M
    free=psutil.virtual_memory().available//M
    margin=headroom()
    if elapsed>t:
        own=psutil.Process()
        desc=own.children(recursive=True)
        vals=[]
        for x in desc:
            try: vals.append(x.memory_info().private)
            except psutil.Error: pass
        current=sum(vals)//M
        if log:
            faults=0
            for child in desc:
                try: faults+=child.memory_info().num_page_faults
                except (psutil.Error,AttributeError): pass
            emit(seconds=round(elapsed,3),processes=len(desc),privateMiB=current,peakJobMiB=peak,availableMiB=free,commitMarginMiB=margin,pageFaultsIncludingSoft=faults)
        print(round(elapsed),'s',len(vals),'descendants',current,'MiB private',peak,'MiB job peak',flush=True)
        t=elapsed+(10 if log else 30)
    if (station or sys.argv[1]=='decade_v10.js') and not grace and (peak>soft*.86 or free<minimum+220 or margin<3450 or elapsed>timeout-min(12,timeout*.25)):
        grace=True
        emit(checkpointRequested=round(elapsed,2),freeMiB=free,marginMiB=margin,peakMiB=peak)
        try:
            p.stdin.write(b'STOP\n')
            p.stdin.flush()
        except OSError: pass
    if peak>soft or free<minimum or margin<3072 or elapsed>timeout:
        if log: emit(terminated=True,seconds=elapsed,freeMiB=free,marginMiB=margin,peakMiB=peak)
        print('TEST GUARD TRIPPED',round(elapsed,2),'seconds',peak,'MiB job peak',psutil.virtual_memory().available//M,'MiB system available',flush=True)
        j.TerminateJobObject(h,2)
    time.sleep(.25)
peak=j.QueryInformationJobObject(h,k)['PeakJobMemoryUsed']//M
if log:
    emit(exit=p.returncode,seconds=time.monotonic()-begin,peakMiB=peak)
    log.close()
print('return',p.returncode,'duration',round(time.monotonic()-begin),'peak',peak)
sys.exit(p.returncode)
