export type Severity = "breaking" | "non-breaking" | "informational";
export type ChangeType = "endpoint"|"method"|"parameter"|"request-body"|"response"|"schema"|"metadata";
export interface Finding { id:string; severity:Severity; changeType:ChangeType; location:string; rule:string; explanation:string; oldValue?:unknown; newValue?:unknown; }
export interface Summary { total:number; breaking:number; nonBreaking:number; informational:number; byChangeType:Record<string,number>; }
export interface Comparison { id:string; name?:string; status:"completed"|"failed"; createdAt:string; summary:Summary; findings:Finding[]; baseline:{title:string;version:string;specVersion:string}; candidate:{title:string;version:string;specVersion:string}; }
export interface ApiError { error:{code:string;message:string;details:unknown[]}; }
