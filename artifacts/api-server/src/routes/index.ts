import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workspaceRouter from "./workspace";
import eventsRouter from "./events";
import contactsRouter from "./contacts";
import dashboardRouter from "./dashboard";
import publicEventsRouter from "./public-events";
import importsRouter from "./imports";
import teamRouter from "./team";

const router: IRouter = Router();

router.use(healthRouter);
router.use(publicEventsRouter);
router.use(importsRouter);
router.use(workspaceRouter);
router.use(teamRouter);
router.use(eventsRouter);
router.use(contactsRouter);
router.use(dashboardRouter);

export default router;
