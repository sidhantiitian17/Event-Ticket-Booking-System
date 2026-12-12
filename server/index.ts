import {createApp} from './app.ts'
const {app}=createApp({dbPath:process.env.DB_PATH||'encore.db',adminEmail:process.env.ADMIN_EMAIL,adminPassword:process.env.ADMIN_PASSWORD})
app.get('/',(_req,res)=>res.send('Encore'))
app.listen(Number(process.env.PORT||3000),'127.0.0.1')
