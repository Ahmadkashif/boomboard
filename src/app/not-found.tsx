import Link from "next/link";
export default function NotFound() {
  return <main className="page narrow"><h1>This page does not exist</h1><p><Link href="/">Go to the home page</Link></p></main>;
}
