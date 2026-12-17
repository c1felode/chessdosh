import ReviewClient from "./review-client";

export const instant = false;

export default function GameReviewPage({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewClient params={params} />;
}
