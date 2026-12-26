"""A made-up house with 48 hours of history, dynamic prices, solar, battery and car: seven rooms on two floors.

Built on the L5_battery fixture (which has no history yet). Used by test_diorama.py and for screenshots:
    python3 tests/rich_house.py <folder>
"""
import json
import math
import os
import random
import re
import sys


EN = {'Woonkamer': 'Living room', 'Keuken': 'Kitchen', 'Hal': 'Hall', 'Slaapkamer': 'Bedroom', 'Werkkamer': 'Study',
      'Badkamer': 'Bathroom', 'Logeerkamer': 'Guest room'}


def build(out, english=False):
    R = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'pages', 'L5_battery') + os.sep; d=json.load(open(R+'mpc.json')); l=json.load(open(R+'live.json')); st=json.load(open(R+'states.json')); random.seed(4)
    S=900; tn=d['t_now']; t0=d['t_past0']; NP=d['n_past']; NF=d['n_future']
    hod=lambda t:((t+3600)%86400)/3600
    PR=[.21,.19,.18,.17,.17,.19,.25,.32,.35,.30,.25,.21,.17,.13,.12,.16,.28,.37,.42,.38,.31,.27,.25,.23]
    price=lambda t:round(PR[int(hod(t))]*(1+.12*math.sin(t/86400*1.7))+.01*math.sin(t/5e3),3)
    sun=lambda t:max(0,math.sin(math.pi*(hod(t)-8.5)/7.6))**1.1*(.55+.45*math.sin(t/86400*2.2+1)) if 8.5<hod(t)<16.1 else 0
    To=lambda t:3.2+3.4*math.cos((hod(t)-14.5)/24*2*math.pi)+2.2*math.sin(t/86400*.9)
    names=[('woonkamer','Woonkamer',0,21,1),('keuken','Keuken',0,20,1),('hal','Hal',0,18,0),('slaapkamer','Slaapkamer',1,18,1),('werkkamer','Werkkamer',1,20,1),('badkamer','Badkamer',1,21.5,1),('logeerkamer','Logeerkamer',1,17.5,0)]
    z0=d['zones'][0]; u0=d['uncontrolled'][0]; pt=[t0+i*S for i in range(NP)]; ft=[tn+j*S for j in range(NF)]
    def T(k,sp,t,b=0):
        h=hod(t); pre=.5*math.exp(-((h-(14 if not b else 18.5))/2.4)**2)+.35*math.exp(-((h-(5 if not b else 7.5))/2)**2)
        return round(sp-.25+pre+(.8*sun(t) if k in(0,4) else .1*sun(t))-.25*(1 if 23<=h or h<6 else 0)+.05*math.sin(t/4e3+k),2)
    zs=[];us=[]
    for k,(i,n,f,sp,c) in enumerate(names):
        TT=[T(k,sp,t) for t in pt]; q=dict(z0 if c else u0); err=[.05+.45*math.exp(-a/70)*abs(math.sin(a/9+k)) for a in range(NP)]
        q.update(id=i,name=n,T=TT,pred1=[None]*4+[round(TT[a]+err[a]*(1 if math.sin(a/14+k)>0 else -1),2) for a in range(4,NP)],pred6=[None]*NP,T_plan=[T(k,sp,t) for t in ft],T_base=[T(k,sp,t,1) for t in ft],rmse_1h=.12+.02*k,rmse_6h=.3)
        s=lambda t:sp+(.5 if 12<hod(t)<16 or 3<hod(t)<6 else -.4 if hod(t)>22 or hod(t)<3 else 0)
        if c: q.update(sp=[s(t) for t in pt],sp_plan=[s(t) for t in ft],sp_base=[sp-(1 if hod(t)>22.5 or hod(t)<6.5 else 0) for t in ft],lower=[sp-1]*NF,upper=[sp+2]*NF); zs.append(q)
        else: q.update(level=f); us.append(q)
    d['zones']=zs; d['uncontrolled']=us
    heat=lambda t,b=0:max(0,(1250-85*To(t))*(1.45 if (12<hod(t)<16 or 2.5<hod(t)<6) else .72) if not b else (1250-85*To(t))*(1.2 if 6<hod(t)<9 or 16<hod(t)<22 else .84))
    pv=lambda t:4200*sun(t); rest=lambda t:260+190*math.exp(-((hod(t)-18.5)/1.8)**2)*4+140*math.exp(-((hod(t)-7.5)/1)**2)*3
    cop=lambda t:round(3.4+.09*(To(t)-3),2); ev=lambda t:7400 if tn<t and 1.5<hod(t)<5 and t<tn+86400 else 0
    soc=[];s=9.0;W=[]
    def bat(t):
        nonlocal s
        h=hod(t); sur=pv(t)-rest(t)-heat(t)/1; w=max(0,min(5000,sur))
        if 1<=h<4: w=3300
        elif 16.5<=h<23 or 6.5<=h<9: w=-min(4200,rest(t)+heat(t)+ (1500 if 17.5<=h<19.5 else 0))
        n=max(1.2,min(15.6,s+w/1000*.25)); w=(n-s)*4000; s=n; return w
    wp=[];
    for t in pt: wp.append(bat(t)); soc.append(s)
    sn=s; wf=[];sf=[]
    P=d['past']; P.update(price=[price(t) for t in pt],To=[round(To(t),1) for t in pt],P=[round(heat(t)) for t in pt],pv=[round(pv(t)) for t in pt],cop=[cop(t) for t in pt],tank=[round(49+4*math.sin(t/9e3),1) for t in pt],bat_soc=[round(x/16*100,1) for x in soc],ev=[0]*NP)
    F=d['future']; F.update(price=[price(t) for t in ft],To=[round(To(t),1) for t in ft],P=[round(heat(t)) for t in ft],P_base=[round(heat(t,1)) for t in ft],pv=[round(pv(t)) for t in ft],cop=[cop(t) for t in ft],tank=[round(49+4*math.sin(t/9e3),1) for t in ft],ev_plan=[ev(t) for t in ft])
    h0=tn//3600*3600; n=168; H=[h0+i*3600 for i in range(n)]
    load=[rest(t+1800)+heat(t+1800)+ev(t+1800) for t in H]; pw=[];sk=[];gw=[];fl=[];why=[]
    for i,t in enumerate(H):
        e0=s
        for q in range(4): bat(t+q*900)
        w=(s-e0)*1000; pw.append(round(w)); sk.append(round(s,2)); gw.append(round(load[i]-pv(t+1800)+w)); fl.append(3.2 if hod(t)<18 else 4.2)
        why.append('charge: solar surplus' if w>50 and pv(t+1800)>1500 else f'charge: {price(t+1800):.2f} €/kWh now, up to 0.44 later' if w>50 else f'sell: {price(t+1800):.2f} €/kWh' if gw[-1]<-300 and w<0 else f'discharge: covers the house at {price(t+1800):.2f} €/kWh' if w<-50 else 'hold: no price gain after losses')
    b=d['battery']; b.update(cap_kwh=16.0,soc_pct=round(sn/16*100,1),soc_kwh=round(sn,2),plan_t0=h0,value={'kwh':sn,'avg_cost_eur_kwh':.19,'value_sell_eur':round(sn*.2,2),'value_peak_eur':round(sn*.4,2),'solar_share':.45},backup_hours_now=14,today={'saved_eur':1.12},learned={'eta':.95,'cap_kwh':15.6,'n':24})
    buy=[price(t+1800) for t in H]; b['plan']=dict(b['plan'],plan_w=pw,soc_kwh=sk,grid_w=gw,floor_kwh=fl,reasons=why,buy_h=buy,sell_h=[round(x-.05,3) for x in buy],week_saving_eur=7.4)
    O=d['outlook']; O['t0']=h0; O['T_o'].update(p50=[round(To(t),1) for t in H],p10=[round(To(t)-.3-i*.02,1) for i,t in enumerate(H)],p90=[round(To(t)+.3+i*.02,1) for i,t in enumerate(H)]); O['price'].update(p50=buy,p10=buy,p90=buy); O['P'].update(p50=[round(heat(t)) for t in H]); O['pv'].update(p50=[round(pv(t+1800)) for t in H])
    O['battery'].update(load_h=[round(x) for x in load],ev_h=[ev(t+1800) for t in H],dhw_h=[0]*n,cap_kwh=16.0,soc_kwh=sk,plan_w=pw,shadow_eur_kwh=[round(max(buy[i:i+18])*.93,3) for i in range(n)])
    O['zones']=[{'id':z['id'],'name':z['name'],'p50':[T(k,names[k][3],t) for t in H],'p10':[T(k,names[k][3],t)-.3 for t in H],'p90':[T(k,names[k][3],t)+.3 for t in H],'sp':[names[k][3]]*n} for k,z in enumerate(zs)]
    nodes=[{'id':k,'T':T(k,sp,tn),'C':[1.8,1.2,.8,1.2,1,.7,1][k],'zid':i,'floor':f,'level':f,'controlled':bool(c),'tau_h':2,'name':n,'inputs':{'radiator':round(heat(tn)*cop(tn)*[.34,.14,0,.15,.17,.2,0][k]) ,'zon':round(420*sun(tn)*(k in(0,4))),'intern':[140,95,10,30,120,25,10][k],'ventilatie':-[90,60,20,40,45,80,20][k]}} for k,(i,n,f,sp,c) in enumerate(names)]
    nodes+= [{'id':7,'T':20.4,'C':25,'zid':'mass0','floor':0,'level':0,'controlled':False,'name':'Massa begane grond'},{'id':8,'T':19.3,'C':25,'zid':'mass1','floor':1,'level':1,'controlled':False,'name':'Massa verdieping'}]
    ed=lambda a,b,G,k:{'a':a,'b':b,'G':G,'kind':k,'flow':round(G*((nodes[a]['T'])-(nodes[b]['T'] if isinstance(b,int) else To(tn) if b=='out' else 9 if b=='attic' else 10)))}
    d['network']=dict(d['network'],nodes=nodes,edges=[ed(k,'out',g,'gevel/ramen') for k,g in enumerate([24,12,7,10,11,8,9])]+[ed(0,1,28,'binnen'),ed(1,2,14,'binnen'),ed(0,2,16,'binnen'),ed(3,4,15,'binnen'),ed(4,5,12,'binnen'),ed(5,6,11,'binnen'),ed(3,6,13,'binnen'),ed(0,3,9,'vloer'),ed(1,5,7,'vloer')]+[ed(k,7 if names[k][2]==0 else 8,110,'lucht-massa') for k in range(7)]+[ed(k,'attic',9,'plafond') for k in(3,4,5,6)])
    hk=pt[-97:]; d['energy']=dict(d['energy'],hist={'t':hk,'grid':[round(rest(t)+heat(t)-pv(t)+wp[NP-97+i]) for i,t in enumerate(hk)],'solar':[round(pv(t)) for t in hk],'battery':[round(x) for x in wp[-97:]],'car':[0]*97,'heat_pump':[round(heat(t)) for t in hk],'rest':[round(rest(t)) for t in hk],'house':[round(rest(t)+heat(t)) for t in hk]})
    fx={'grid':round(rest(tn)+heat(tn)-pv(tn)+wp[-1]),'solar':round(pv(tn)),'battery':round(wp[-1]),'house':round(rest(tn)+heat(tn)),'heat_pump':round(heat(tn)),'car':0,'rest':round(rest(tn))}
    nv=d['now_values']; nv.update(t_out=round(To(tn),1),price=price(tn),price_live=price(tn),hp_power_w=round(heat(tn)),bat_soc=b['soc_pct'],tank=round(49+4*math.sin(tn/9e3),1),T=[z['T'][-1] for z in zs],sp=[z['sp'][-1] for z in zs],zones={z['id']:{'t':z['T'][-1],'sp':z['sp'][-1]} for z in zs})
    l['now_values']=nv; l['energy']=dict(l.get('energy') or {},flows=fx); d['energy']['flows']=fx
    co=lambda q:round(sum(a*p for a,p in zip(F[q],F['price']))/4e3,2); d['kpi'].update(cost_plan=co('P'),cost_base=co('P_base'),kwh_plan=round(sum(F['P'])/4e3,1),kwh_base=round(sum(F['P_base'])/4e3,1))
    rows=[('Comfort',7.9,29,.1,1.2),('Balans',6.6,25.6,.2,3.1),('Zuinig',5.6,21.9,1.1,6.4),('Goedkoop',5.1,23.4,1.8,7.6),('Gezonde lucht',7.4,27.8,.3,2.4),('Zon',6.1,25,.6,4.8)]
    kw=round(sum(F['P'])/4e3,1); f=co('P')/6.6; g=kw/25.6; rows=[(p,round(e*f,2),round(k*g,1),u,v) for p,e,k,u,v in rows]
    d['goals']['pareto']={'rows':[{'profile':p,'active':p=='Balans','energie':e,'kwh':k,'kh_onder':u,'kh_voorkeur':v} for p,e,k,u,v in rows]}
    st.update({'person.resident_1':{'state':'home','attributes':{}},'person.resident_2':{'state':'not_home','attributes':{}},'switch.mpc_heating_presence_override':{'state':'off','attributes':{}}})
    d['presence']=dict(d.get('presence') or {},detectors=['person.resident_1','person.resident_2'],override_entity='switch.mpc_heating_presence_override',present=True,by='detected')
    for i,n,f,sp,c in names:
        if c: st['number.mpc_heating_voorkeur_'+i]={'state':str(sp if i in('woonkamer','badkamer') else 0),'attributes':{'min':0,'max':25,'step':.5}}
    if english:
        for x in (zs, us, nodes, O['zones']):
            for q in x: q['name'] = EN.get(q['name'], q['name'])
    D = out; txt=json.dumps(d)
    if english:
        for a,b in EN.items(): txt=re.sub(r'\b'+a+r'\b',b,txt)
    open(D+'/mpc.json','w').write(txt); json.dump(l,open(D+'/live.json','w')); json.dump(st,open(D+'/states.json','w'))


if __name__ == "__main__":
    build(sys.argv[1], english="en" in sys.argv[2:])
