import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import teachersRouter from "./teachers";
import classesRouter from "./classes";
import studentsRouter from "./students";
import postsRouter from "./posts";
import attendanceRouter from "./attendance";
import statsRouter from "./stats";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(teachersRouter);
router.use(classesRouter);
router.use(studentsRouter);
router.use(postsRouter);
router.use(attendanceRouter);
router.use(statsRouter);

export default router;
