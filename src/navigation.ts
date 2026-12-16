export function setupNavigation() {
  const menu = document.querySelector<HTMLButtonElement>('header .menu')!
  const navigation = document.getElementById('navigation')!
  const mobile = matchMedia('(max-width: 760px)')

  // Keep the disclosure immediately before its links in the mobile tab order.
  function placeNavigation() {
    const focused = navigation.querySelector<HTMLElement>(':focus')
    navigation.classList.remove('open')
    menu.setAttribute('aria-expanded', 'false')
    if (mobile.matches) menu.after(navigation)
    else document.querySelector('header .brand')!.after(navigation)
    if (focused) (mobile.matches ? menu : focused).focus()
  }
  placeNavigation()
  mobile.addEventListener('change', placeNavigation)

  for (const button of document.querySelectorAll<HTMLButtonElement>('.menu, .listen button')) {
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    const expanded = () => button.getAttribute('aria-expanded') === 'true'
    function toggle(open: boolean) {
      button.setAttribute('aria-expanded', String(open))
      if (button === menu) navigation.classList.toggle('open', open)
      else {
        panel.hidden = !open
        if (open) {
          panel.classList.remove('align-start')
          if (panel.getBoundingClientRect().left < 0) panel.classList.add('align-start')
        }
      }
    }
    button.onclick = event => {
      toggle(!expanded())
      if (button === menu && expanded() && event.detail === 0) navigation.querySelector('a')!.focus()
    }
    document.addEventListener('click', event => {
      if (!button.contains(event.target as Node)) toggle(false)
    })
    document.addEventListener('focusin', event => {
      const target = event.target as Node
      if (!button.contains(target) && !panel.contains(target)) toggle(false)
    })
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && expanded()) {
        toggle(false)
        button.focus()
      }
    })
  }
}
