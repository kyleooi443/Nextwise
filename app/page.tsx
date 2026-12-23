import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { BrandSymbol } from "@/components/brand-symbol";
import styles from "./landing.module.css";

export default function Home() {
  return <main className={styles.landing}>
    <div className={styles.content}>
      <div className={styles.brand}><BrandSymbol />nextwise</div>
      <h1>Stop planning. <span>Start doing.</span></h1>
      <p>Pick a task. Set aside time.<br />Track your focus each day.</p>
      <div className={styles.actions}>
        <Link href="/today">Open Nextwise <ArrowRight size={19} aria-hidden="true" /></Link>
        <a className={styles.star} href="https://github.com/kyleooi443/Nextwise" target="_blank" rel="noopener noreferrer" aria-label="Give me a star on GitHub (opens in a new tab)">
          <Star size={18} aria-hidden="true" /> Give me a star
        </a>
      </div>
      <small>No account needed. <span>Sign in later from Settings.</span></small>
    </div>
  </main>;
}
