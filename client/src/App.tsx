import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import IssuePage from "./pages/IssuePage";
import ResultsPage from "./pages/ResultsPage";
import TrendsPage from "./pages/TrendsPage";
import SubmitPage from "./pages/SubmitPage";
import ProfilePage from "./pages/ProfilePage";

export default function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/issue/:slug" component={IssuePage} />
      <Route path="/results/:slug" component={ResultsPage} />
      <Route path="/trends" component={TrendsPage} />
      <Route path="/submit" component={SubmitPage} />
      <Route path="/profile" component={ProfilePage} />
      <Route>
        <div className="min-h-screen flex items-center justify-center text-zinc-600 text-sm">
          Page not found.
        </div>
      </Route>
    </Switch>
  );
}
