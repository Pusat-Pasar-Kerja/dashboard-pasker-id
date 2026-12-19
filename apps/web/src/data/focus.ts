/** After a form was refused: go to the first field that needs attention. */
export function focusFirstError(form: HTMLElement): void {
  // The messages appear with the next drawing.
  window.setTimeout(() => {
    form.querySelector<HTMLElement>('[aria-invalid="true"], [data-error] input')?.focus()
  }, 0)
}
