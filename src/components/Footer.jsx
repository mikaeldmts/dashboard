import { motion } from "framer-motion";
import { useI18n } from "../lib/i18n.jsx";

export function Footer() {
  const { t } = useI18n();
  return (
    <motion.footer
      className="site-footer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45, delay: 0.35 }}
    >
      <div className="site-footer-inner">
        <span>{t("footer.text")}</span>
      </div>
    </motion.footer>
  );
}

export default Footer;
