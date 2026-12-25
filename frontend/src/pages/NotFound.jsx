import { Link } from "react-router-dom";

const NotFound = () => {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-6xl font-extrabold text-gray-900 tracking-tight">404</h1>
      <p className="mt-3 text-lg font-semibold text-gray-800">Page Not Found</p>
      <p className="mt-1.5 text-sm text-gray-500 max-w-md">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#242221] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#382b1d] transition-colors"
      >
        Back to Home
      </Link>
    </div>
  );
};

export default NotFound;
