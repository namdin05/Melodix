import { TagRepository } from "../repositories/tag-repository.js";
import { AppError } from "../utils/app-error.js";

export class TagService {
  constructor(private readonly repository: TagRepository) {}

  list() {
    return this.repository.list();
  }

  create(name: string) {
    return this.repository.create(name);
  }

  async update(id: string, name: string) {
    const tag = await this.repository.update(id, name);
    if (!tag) throw new AppError(404, "TAG_NOT_FOUND", "Tag not found");
    return tag;
  }

  async delete(id: string) {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw new AppError(404, "TAG_NOT_FOUND", "Tag not found");
  }
}
