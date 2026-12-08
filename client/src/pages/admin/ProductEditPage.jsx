import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { ProductFormWizard } from "./ProductCreateWizard.jsx";

export const ProductEditPage = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("products:write");

  if (!canWrite) {
    return <Navigate to="/admin/products" replace />;
  }

  return (
    <div className="space-y-4">
      <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link to="/admin/dashboard" className="text-brand-800 hover:underline">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link to="/admin/products" className="text-brand-800 hover:underline">
              Products
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-slate-800">Edit</li>
        </ol>
      </nav>
      <ProductFormWizard
        variant="page"
        mode="edit"
        productId={productId}
        token={token}
        onDismiss={() => navigate("/admin/products")}
        onFinished={() => navigate("/admin/products")}
      />
    </div>
  );
};
