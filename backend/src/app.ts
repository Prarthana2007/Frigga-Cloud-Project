import express,{Request,Response,NextFunction} from "express"; import cors from "cors"; import {router} from "./api/routes"; import {databaseReady} from "./persistence/store";
export const app=express();
app.use(cors({origin:(process.env.CORS_ORIGINS||"http://localhost:5173").split(",")}));
app.use(express.json({limit:"6mb"}));
app.get("/api/health",(_req,res)=>res.json({status:"ok",database:databaseReady()?"mongodb":"memory",timestamp:new Date().toISOString()}));
app.use("/api",router);
app.use((_req,res)=>res.status(404).json({error:{code:"NOT_FOUND",message:"Route not found",details:[]}}));
app.use((e:any,_req:Request,res:Response,_next:NextFunction)=>{
  console.error(e);
  const isPayload=e?.type==="entity.too.large";
  res.status(isPayload?413:e.status||500).json({error:{
    code:isPayload?"PAYLOAD_TOO_LARGE":"INTERNAL_ERROR",
    message:isPayload?"Request body exceeds the configured limit":"Unexpected server error",
    details:[]
  }});
});
