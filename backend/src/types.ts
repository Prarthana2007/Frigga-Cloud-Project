export type NormalizedContract = {
  title:string; version:string; specVersion:"swagger-2.0"|"openapi-3.0"|"openapi-3.1";
  operations: Operation[]; metadata:Record<string,unknown>;
};
export type Operation = {
  id:string; path:string; method:string; summary?:string; parameters:Parameter[];
  requestBody?:{required:boolean; content:Record<string,{schema:unknown}>}; responses:Record<string,{description?:string;content:Record<string,{schema:unknown}>}>;
};
export type Parameter={name:string;in:string;required:boolean;schema:unknown};
