import { serve } from "../shared/server.mjs"
import { render } from "./store.mjs"

serve(render, "market")
