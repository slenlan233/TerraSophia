url='https://slenlan233.github.io/TerraSophia/'
repo='https://github.com/slenlan233/TerraSophia/blob/main/'
latest=data[-1]['id']
def save(name,body):P(name).write_bytes((body.rstrip()+'\n').encode())
log='# TerraSophia · CHANGELOG\n\nSnapshots in research order · 原有快照按研究顺序排列，时间戳为整理时间。性能测试的工作负载各异。\n'
for v in data:
 k=v['id']
 report='research/'+v['report']+'.md'
 title=k+' · '+v['title'][0]+' / '+v['title'][1]
 note=f"""## {title}

{v['method'][0]}

{v['result'][0]}

{v['method'][1]}

{v['result'][1]}

**历史计时 / Historical timing**　{v['perf'] if v['perf']!='—' else '未见统一性能基准 / No comparable benchmark archived.'}

[运行 / Run]({url}{k}.html) · [源码 / Source]({repo}{v['src']}) · [记录 / Record]({repo}{report})

"""
 if k.startswith('v10-stage'):note+='补录版本，请使用标签内 '+v['src']+'。Use this path inside the supplemental tag.\n\n'
 if k in ['v1','v2','v3','v4']:note+='早期条目以源码和浏览器启动检查为据，构想文件提供历史背景。Early entries describe implementation and launch checks only.\n\n'
 save('releases/'+k+'.md',note)
 log+='\n'+note
save('CHANGELOG.md',log)
for i,name in enumerate(['README.md','README.en.md']):
 def t(a,b):return [a,b][i]
 intro=P('tools/intro.'+str(i)+'.md').read_text('utf8')
 table=t('|版本|世界与研究方法|结果与限制|','|Edition|World and method|Evidence and limits|')+'\n|---|---|---|\n'
 for v in data:
  table+=f"|[{v['id']} · {v['title'][i]}]({url}{v['id']}.html)|{v['method'][i]}|{v['result'][i]} [↗](research/{v['report']}.md)|\n"
 graph=' → '.join(v['title'][i] for v in data)
 flow='\n'.join('  E'+str(j)+'["'+v['title'][i]+'"]'+(' --> E'+str(j+1) if j+1<len(data) else '') for j,v in enumerate(data))
 save(name,f"""<img src="museum/mark.svg" width="60" alt="TerraSophia">

# TerraSophia · 山海求知

[演化博物馆 / Museum]({url})　·　[启动 / Launch {latest.upper()}]({url}{latest}.html)　·　[中文](README.md) / [English](README.en.md)

**An evolving world. An evolving understanding.**  
世界不断演化，认知不断生长。

{intro}

## {t('演化图与证据','Evolution and evidence')}

```mermaid
flowchart TD
{flow}
```

{table}

[CHANGELOG](CHANGELOG.md) · [History](docs/History.md) · [Methods](docs/Methods.md) · [SHA-256](history/SHA256SUMS) · [Release guide](PUBLISH.md)
""")
