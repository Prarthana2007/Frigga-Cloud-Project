import {describe,it,expect} from "vitest"; import {parseContract} from "./parser"; import {compareContracts} from "../comparison/engine";
const spec=(title:string,method="get")=>JSON.stringify({openapi:"3.1.0",info:{title,version:"1"},paths:{"/pets":{[method]:{responses:{200:{description:"ok",content:{ "application/json":{schema:{type:"array",items:{type:"string"}}}}}}}}}});
describe("contract parser and comparison",()=>{
  it("parses OpenAPI and compares deterministically",()=>{
    const a=parseContract(spec("A"),"json"),b=parseContract(spec("B","post"),"json");
    const first=compareContracts(a,b),second=compareContracts(a,b);
    expect(first.summary.total).toBeGreaterThan(0);
    expect(first.findings).toEqual(second.findings);
  });
  it("rejects unsupported versions",()=>{expect(()=>parseContract(JSON.stringify({swagger:"1.0"}),"json")).toThrow();});
  it("resolves local refs",()=>{const s=JSON.stringify({openapi:"3.0.0",info:{title:"A",version:"1"},components:{schemas:{Pet:{type:"object"}}},paths:{"/pets":{get:{responses:{200:{description:"ok",content:{ "application/json":{schema:{'$ref':'#/components/schemas/Pet'}}}}}}}}});expect(parseContract(s,"json").operations[0].responses["200"].content["application/json"].schema).toEqual({type:"object"});});
});
