import React from "react"; import ReactDOM from "react-dom/client"; import {BrowserRouter} from "react-router-dom"; import {QueryClient,QueryClientProvider} from "@tanstack/react-query"; import {FluentProvider,webLightTheme} from "@fluentui/react-components"; import App from "./App"; import "./styles.css";
const query=new QueryClient();
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><QueryClientProvider client={query}><FluentProvider theme={webLightTheme}><BrowserRouter><App/></BrowserRouter></FluentProvider></QueryClientProvider></React.StrictMode>);
