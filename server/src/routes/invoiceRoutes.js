import { Router } from "express";
import { invoiceController } from "../controllers/invoiceController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { bookingAccountSchema, generateInvoiceSchema } from "../validators/invoiceValidators.js";
import { invoiceListQuerySchema } from "../validators/invoiceListValidators.js";

const router = Router();

// Invoices cover every operator at an airport, so they are admin-only.
router.use(authenticate, authorize("admin"));

router.get("/", validateRequest(invoiceListQuerySchema), invoiceController.list);
router.get("/accounts", invoiceController.listAccounts);
router.get("/:id/csv", invoiceController.exportCsv);
router.get("/:id/pdf", invoiceController.exportPdf);
router.get("/:id", invoiceController.getById);
router.post("/generate", validateRequest(generateInvoiceSchema), invoiceController.generate);
router.post("/accounts", validateRequest(bookingAccountSchema), invoiceController.saveAccount);

export default router;
