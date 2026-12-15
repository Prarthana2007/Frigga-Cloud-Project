import "dotenv/config"; import {app} from "./app"; import {connectMongo} from "./persistence/store";
const port=Number(process.env.PORT||4000);
connectMongo(process.env.MONGODB_URI||"mongodb://localhost:27017/api-contract-guardian").then(ok=>console.log(ok?"MongoDB connected":"MongoDB unavailable; using in-memory store"));
app.listen(port,()=>console.log(`API Contract Guardian listening on ${port}`));
