import { Lock, Sparkles } from "lucide-react";
import { motion } from "framer-motion";

export function PremiumGate({ children, isPremium, onSubscribe, label = "Assine para liberar" }) {
  if (isPremium) return children;

  return (
    <div className="premium-gate">
      <div className="premium-gate-content" aria-hidden="true">
        {children}
      </div>
      <div className="premium-gate-overlay">
        <motion.div
          className="premium-gate-box"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <span className="premium-gate-icon" aria-hidden="true">
            <Lock size={17} />
          </span>
          <strong>{label}</strong>
          <p>Previsões, radar de risco e séries analíticas completas são exclusivos do plano Premium.</p>
          <button type="button" className="premium-gate-btn" onClick={onSubscribe}>
            <Sparkles size={14} aria-hidden="true" />
            Assinar agora
          </button>
        </motion.div>
      </div>
    </div>
  );
}

export default PremiumGate;
