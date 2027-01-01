import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Same as react-router's <Navigate replace>. react-router lives in the main
 * chunk, so importing Navigate would add about 0.7 kB to every public page.
 */
export default function Redirect({ to, from }: { to: string; from?: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate(to, { replace: true, state: from ? { from } : null });
  }, [navigate, to, from]);
  return null;
}
