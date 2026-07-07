export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#FBF9F3] text-[#1C1917]">
      {children}
    </div>
  );
}
