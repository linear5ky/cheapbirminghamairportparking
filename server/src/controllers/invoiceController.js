import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { invoiceExportService } from "../services/invoiceExportService.js";
import { invoiceService } from "../services/invoiceService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const invoiceController = {
  generate: asyncHandler(async (req, res) => {
    const invoice = await invoiceService.generate(req.validated.body, req.user._id);
    await auditService.logFromRequest(req, {
      action: "invoice.generate",
      resource: "invoice",
      resourceId: invoice._id,
      metadata: { invoiceType: invoice.invoiceType, totals: invoice.totals }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: invoice });
  }),

  list: asyncHandler(async (req, res) => {
    const data = await invoiceService.list(req.query);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  exportCsv: asyncHandler(async (req, res) => {
    const invoice = await invoiceService.getById(req.params.id);
    await auditService.logFromRequest(req, {
      action: "invoice.export.csv",
      resource: "invoice",
      resourceId: invoice._id
    });
    const csv = invoiceExportService.buildCsv(invoice);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="invoice-${invoice._id}.csv"`);
    res.send(`\uFEFF${csv}`);
  }),

  exportPdf: asyncHandler(async (req, res) => {
    const invoice = await invoiceService.getById(req.params.id);
    await auditService.logFromRequest(req, {
      action: "invoice.export.pdf",
      resource: "invoice",
      resourceId: invoice._id
    });
    invoiceExportService.streamPdf(invoice, res);
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await invoiceService.getById(req.params.id);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  saveAccount: asyncHandler(async (req, res) => {
    const data = await invoiceService.saveAccount(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "invoice.account.save",
      resource: "booking_account",
      resourceId: data._id,
      metadata: { airport: data.airport }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  listAccounts: asyncHandler(async (req, res) => {
    const data = await invoiceService.listAccounts();
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
