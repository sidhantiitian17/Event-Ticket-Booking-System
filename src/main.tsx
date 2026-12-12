import {useEffect,useState,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowUpRight,MapPin,Search,SlidersHorizontal,X,LogOut,Minus,Plus,Ticket,CalendarDays} from 'lucide-react'
import {money,when,started,photo,request,categories,type Session,type Show,type Receipt} from './lib'
import {Brand,Auth,Submit,EventForm} from './forms'
import '@fontsource-variable/space-grotesk'
import '@fontsource/anton'
import './style.css'

type Action={kind:'Book tickets'|'Edit event'|'Delete event'|'Add seats',show:Show}|{kind:'Cancel booking',receipt:Receipt}|{kind:'New event'}
function Modal({action,close,done}:{action:Action,close:()=>void,done:(tickets?:boolean)=>void}){
 const [qty,setQty]=useState(1)
 function content():ReactNode{
 if(action.kind==='New event'||action.kind==='Edit event')return <EventForm show={'show' in action?action.show:undefined} done={()=>done()}/>
 if(action.kind==='Cancel booking')return <Submit label="Confirm cancellation" action={async()=>{await request('bookings/'+action.receipt.id+'/cancel',{});done()}}>
 <p>Release your tickets for {action.receipt.name}? This cannot be undone.</p></Submit>
 const show=action.show,path='events/'+show.id
 if(action.kind==='Delete event')return <Submit label="Confirm deletion" action={async()=>{await request(path,undefined,'DELETE');done()}}><p>Remove {show.name} from the lineup?</p></Submit>
 if(action.kind==='Add seats')return <Submit label="Add seats" action={async data=>{await request(path+'/add-seats',{seats:Number(data.get('seats'))});done()}}><label>Extra seats for {show.name}<input name="seats" type="number" min={1} required/></label></Submit>
 return <Submit label="Confirm booking" action={async()=>{await request(path+'/book',{tickets:qty});done(true)}}>
 <img src={photo(show)} className="w-full h-36 object-cover rounded-xl" alt=""/>
 <div><h3>{show.name}</h3><p>{when(show.date)}<br/>{show.venue}</p></div>
 <div className="spread"><span>Tickets · {money(show.price)} each</span><div className="flex gap-3 items-center">
 <button type="button" aria-label="Decrease quantity" disabled={qty===1} onClick={()=>setQty(qty-1)}><Minus/></button>{qty}
 <button type="button" aria-label="Increase quantity" disabled={qty>=show.seats} onClick={()=>setQty(qty+1)}><Plus/></button></div></div>
 <div className="spread border-t border-white/20 pt-4"><b>Total</b><h3>{money(qty*show.price)}</h3></div></Submit>
 }
 return <dialog aria-label={action.kind} ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={close}><div className="spread mb-5"><h3>{action.kind}</h3><button aria-label="Close" onClick={close}><X/></button></div>{content()}</dialog>
}
const blank={name:'',venue:'',category:'',from:'',to:'',minPrice:'',maxPrice:''}
function Explorer({session,leave}:{session:Session,leave:()=>void}){
 const [page,setPage]=useState('Discover'),[events,setEvents]=useState<Show[]>([]),[tickets,setTickets]=useState<Receipt[]>([])
 const [filters,setFilters]=useState(blank),[expanded,expand]=useState(false),[modal,setModal]=useState<Action>(),[rev,refresh]=useState(0)
 const [error,setError]=useState(''),[loading,setLoading]=useState(true)
 const history=page==='My bookings',manage=page==='Manage'
 const filtered=Object.values(filters).some(Boolean)
 useEffect(()=>{
 let active=true
 const timer=setTimeout(async()=>{
 setError('');setLoading(true)
 const qs=new URLSearchParams(Object.entries(filters).filter(([,v])=>v))
 try{
 if(history){const data=await request<Receipt[]>('bookings/me');if(active)setTickets(data)}
 else{const data=await request<Show[]>(filtered?'events/search?'+qs:'events');if(active)setEvents(data)}
 }catch(e){if(active)setError((e as Error).message)}
 finally{if(active)setLoading(false)}
 },150)
 return ()=>{active=false;clearTimeout(timer)}
 },[page,filters,rev])
 useEffect(()=>{const id=setInterval(()=>refresh(n=>n+1),30000);return ()=>clearInterval(id)},[])
 function navigate(target:string){setPage(target);setLoading(true);setFilters(blank);expand(false);window.scrollTo(0,0)}
 const featured=events.find(e=>e.seats>0&&!started(e.date))
 const book=(show:Show)=>setModal({kind:'Book tickets',show})
 return <>
 <header><div className="wrap spread"><Brand/><nav>{['Discover','My bookings',...(session.role==='admin'?['Manage']:[])].map(item=><button key={item} aria-current={page===item?'page':undefined} onClick={()=>navigate(item)}>{item}</button>)}</nav>
 <div className="flex items-center gap-4"><b className="avatar" title={session.email}>{session.email[0].toUpperCase()}</b><button aria-label="Sign out" title="Sign out" onClick={leave}><LogOut size={19}/></button></div></div></header>
 <main className="wrap pb-16">
 {!manage&&!history&&!filtered&&featured&&!error&&<section className="hero" style={{backgroundImage:'linear-gradient(90deg,rgba(6,7,5,.89),transparent 90%),linear-gradient(0deg,#08090999,transparent),url('+photo(featured)+')'}}>
 <span className="live"><i/> Featured event</span><h1>{featured.name}</h1>
 <div className="facts"><span><CalendarDays/>{when(featured.date)}</span><span><MapPin/>{featured.venue}</span></div>
 <button className="accent" onClick={()=>book(featured)}>Book tickets <ArrowUpRight size={19}/></button></section>}
 <div className="toolbar spread"><h2>{history?page:manage?'Manage events':'Upcoming events'}</h2>
 {manage&&<button className="accent" onClick={()=>setModal({kind:'New event'})}><Plus/>New event</button>}
 {!history&&<div className="search flex gap-2"><label><Search size={18}/><input aria-label="Search events" placeholder="Search events" value={filters.name} onChange={e=>setFilters({...filters,name:e.target.value})}/></label>
 <button className="outline-btn" aria-expanded={expanded} onClick={()=>expand(!expanded)}><SlidersHorizontal size={16}/>Filters</button></div>}</div>
 {!history&&<>
 <div className="chips flex gap-2 flex-wrap">{['',...categories].map(c=><button key={c} aria-pressed={filters.category===c} onClick={()=>setFilters({...filters,category:c})}>{c||'All events'}</button>)}{filtered&&<button onClick={()=>setFilters(blank)}>Clear all <X size={14}/></button>}</div>
 {expanded&&<div className="grid gap-3 grid-cols-2 lg:grid-cols-5 mt-4">{([['venue','Venue','text'],['from','From','date'],['to','Until','date'],['minPrice','Min ₹','number'],['maxPrice','Max ₹','number']] as const).map(([key,label,type])=><label key={key}>{label}<input type={type} min={type==='number'?0:undefined} value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}/></label>)}</div>}
 </>}
 {error?<p role="alert">{error}</p>:loading?<p role="status" className="mt-8">Loading…</p>:history?<div className="grid gap-4">{tickets.length===0&&<p>No bookings yet. Choose a show in Discover.</p>}
 {tickets.map(t=><article className="pass" key={t.id}><Ticket/><div><p>#{t.id} · {t.code}</p><h3>{t.name}</h3><p>{when(t.date)} · {t.venue}</p><small>Booked {when(t.bookedAt)}</small></div>
 <div><b>{t.tickets} {t.tickets===1?'ticket':'tickets'}</b><p>{money(t.totalPrice)}</p><span className="status">{t.status}</span></div>
 {t.status==='confirmed'&&!started(t.date)&&<button className="outline-btn" onClick={()=>setModal({kind:'Cancel booking',receipt:t})}>Cancel booking</button>}</article>)}</div>:
 <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 mt-6">
 {!events.length&&<p>No upcoming events found.</p>}
 {events.map(s=><article className="card" key={s.id}><figure><img src={photo(s)} alt=""/><span>{s.category}</span></figure>
 <time>{when(s.date)}</time><h3>{s.name}</h3><p className="flex gap-1 items-center"><MapPin size={16}/>{s.venue}</p>
 <div className="spread mt-4"><b>{money(s.price)}</b>{manage?<small>{s.seats} seats · {s.code}</small>:<button className="outline-btn" disabled={!s.seats||started(s.date)} onClick={()=>book(s)}>{started(s.date)?'Started':s.seats?'Book':'Sold out'}<ArrowUpRight size={16}/></button>}</div>
 {manage&&<div className="flex flex-wrap gap-2 mt-3">{(['Edit event','Add seats','Delete event'] as const).map(kind=><button className="outline-btn" key={kind} onClick={()=>setModal({kind,show:s})}>{kind.replace(' event','')}</button>)}</div>}</article>)}</div>}
 </main>
 {modal&&<Modal action={modal} close={()=>setModal(undefined)} done={toTickets=>{setModal(undefined);if(toTickets)navigate('My bookings');refresh(n=>n+1)}}/>}
 </>
}
function App(){
 const [session,set]=useState<Session|null>(()=>JSON.parse(sessionStorage.getItem('session')||'null'))
 return session?<Explorer session={session} leave={()=>{sessionStorage.removeItem('session');set(null)}}/>:<Auth enter={s=>{sessionStorage.setItem('session',JSON.stringify(s));set(s)}}/>
}
createRoot(document.getElementById('root')!).render(<App/>)
