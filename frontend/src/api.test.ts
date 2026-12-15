import {describe,it,expect} from "vitest"; import {api} from "./api";
describe("API client",()=>{it("creates a comparison request",()=>{expect(api.create).toBeTypeOf("function");});});
