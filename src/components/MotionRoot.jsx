import { MotionConfig } from "framer-motion";

/* Só monta depois do Entrar. A porta não pode baixar o framer-motion. */
export function MotionRoot({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export default MotionRoot;
