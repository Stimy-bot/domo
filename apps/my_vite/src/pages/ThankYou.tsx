// apps/my_vite/src/pages/Thank-you.tsx
import { Button } from "@domo/shared/reusableComponents/src";
import { navigate } from "../lib/navigation";

function ThankYou() {
  const goHome = () => {
    navigate("/");
  };
  return (
    <main className="h-screen w-screen flex flex-col justify-center items-center bg-dark-hard">
      <h1 className="text-7xl mt-14 font-extrabold text-white tracking-widest">
        Thank You!
      </h1>
      <div className="bg-[#FF6A3D] px-2 text-sm rounded rotate-12 absolute">
        Your message has been received. We'll be in touch soon.
      </div>
      <span>
        <Button
          type="button"
          onClick={goHome}
          className="relative block px-8 py-3 bg-gray-800 border border-current text-[#FF6A3D] mt-5"
        >
          Home&nbsp;&rarr;
        </Button>
      </span>
    </main>
  );
}

export { ThankYou };
