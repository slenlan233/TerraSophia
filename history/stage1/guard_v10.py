import sys
import win32job as j,win32api,psutil,subprocess,os,time
M=1048576
if len(sys.argv)<2 or sys.argv[1] not in ['decade_v10.js','test_browser_v10.js','test_recovery_v10.js','test_pulse_v10.js','test_v10.js','evaluate_v10.js','bench_v10.js','test_compute_v10.js','test_operator_v10.js','test_inversion_v10.js','test_theory_v10.js','test_schedule_v10.js']:
    sys.exit('Unsupported test entry')
small = sys.argv[1] in {'test_v10.js','test_operator_v10.js','test_theory_v10.js','test_inversion_v10.js','test_schedule_v10.js'}
hard,soft,minimum,heap = (512,400,3700,192) if small else (2048,1740,3350,480)
if sys.argv[1]=='test_compute_v10.js':
    hard,soft,minimum,heap=1024,870,3550,128
if sys.argv[1]=='test_browser_v10.js':
    hard,soft,minimum,heap=1216,1100,3350,160
if sys.argv[1]=='test_pulse_v10.js':
    hard,soft,minimum,heap=920,830,3350,128
if psutil.virtual_memory().available <= (minimum+hard if hard<2048 else 4800)*M:
    sys.exit('Not enough headroom to start the bounded test')
timeout=int(os.environ.get('GRID_TIMEOUT','2400'))
if not 1<=timeout<=2400:
    sys.exit('Require timeout in 1..2400 seconds')
own=psutil.Process()
own.cpu_affinity(own.cpu_affinity()[:2 if small else 4])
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
p=subprocess.Popen(['node','--max-old-space-size='+str(heap),'--expose-gc',*sys.argv[1:]])
high=0
t=0
while p.poll() is None:
    elapsed=time.monotonic()-begin
    peak=j.QueryInformationJobObject(h,k)['PeakJobMemoryUsed']//M
    if elapsed>t:
        own=psutil.Process()
        desc=own.children(recursive=True)
        vals=[]
        for x in desc:
            try: vals.append(x.memory_info().private)
            except psutil.Error: pass
        current=sum(vals)//M
        print(round(elapsed),'s',len(vals),'descendants',current,'MiB private',peak,'MiB job peak',flush=True)
        t=elapsed+30
    if peak>soft or psutil.virtual_memory().available<minimum*M or elapsed>timeout:
        print('TEST GUARD TRIPPED',round(elapsed,2),'seconds',peak,'MiB job peak',psutil.virtual_memory().available//M,'MiB system available',flush=True)
        j.TerminateJobObject(h,2)
    time.sleep(.25)
print('return',p.returncode,'duration',round(time.monotonic()-begin),'peak',j.QueryInformationJobObject(h,k)['PeakJobMemoryUsed']//M)
sys.exit(p.returncode)
