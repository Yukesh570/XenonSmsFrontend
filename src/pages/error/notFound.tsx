import { useNavigate } from "react-router-dom";
import { ArrowLeft, Home } from "lucide-react";
import Button from "../../components/ui/Button";
import StatusPage from "../../components/ui/StatusPage";

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <StatusPage
      code="404"
      title="Page Not Found"
      description={
        <>
          Oops! The page you’re looking for doesn’t exist.
          <br />
          It may have been moved or removed.
        </>
      }
      illustration={
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-36 h-36 mb-4"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="88" stroke="var(--color-primary)" strokeOpacity="0.2" strokeWidth="3" />
          <circle cx="100" cy="100" r="64" fill="var(--color-primary)" fillOpacity="0.12" />
          <circle cx="94" cy="94" r="28" fill="var(--color-primary)" />
          <path d="M115 115L134 134" stroke="var(--color-primary)" strokeWidth="10" strokeLinecap="round" />
          <path d="M86 86L102 102M102 86L86 102" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      }
      actions={
        <>
          <Button
            variant="secondary"
            leftIcon={<ArrowLeft size={14} />}
            onClick={() => navigate(-1)}
          >
            Go Back
          </Button>
          <Button
            variant="primary"
            leftIcon={<Home size={14} />}
            onClick={() => navigate("/")}
          >
            Go Back Home
          </Button>
        </>
      }
    />
  );
};

export default NotFound;
