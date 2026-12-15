// Expected error: the promotion is not safe right now and nothing was touched (exit code 2).

export class PromotionRejection extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "PromotionRejection";
  }
}
