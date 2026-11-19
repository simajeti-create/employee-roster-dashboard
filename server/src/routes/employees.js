import { Router } from 'express';
import * as employeeController from '../controllers/employeeController.js';

const router = Router();

router.get('/', employeeController.list);
router.post('/import', employeeController.importBulk);
router.get('/:id', employeeController.get);
router.post('/', employeeController.create);
router.put('/:id', employeeController.update);
router.post('/:id/reset-password', employeeController.resetPassword);
router.delete('/:id', employeeController.remove);

export default router;
