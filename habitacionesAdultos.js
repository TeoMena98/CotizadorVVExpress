
export function distribuir_huespedesAdultos(totalAdultos, totalNinos, maxAdultos = 2, maxNinos = 3) {
    const habitaciones = [];

    if (totalAdultos % 2 === 1) {
        maxAdultos = 3;
    } else {
        maxAdultos = 2;
    }

    while (totalAdultos > 0 && habitaciones.length < 4) {
        const habAdultos = Math.min(totalAdultos, maxAdultos);
        habitaciones.push({ adultos: habAdultos, ninos: 0 });
        totalAdultos -= habAdultos;
    }

    let i = 0;
    while (totalNinos > 0 && i < habitaciones.length) {
        const capacidadRestante = 4 - habitaciones[i].adultos - habitaciones[i].ninos;
        if (capacidadRestante > 0 && habitaciones[i].adultos > 0) {
            const habNinos = Math.min(totalNinos, capacidadRestante, maxNinos - habitaciones[i].ninos);
            if (habNinos > 0) {
                habitaciones[i].ninos += habNinos;
                totalNinos -= habNinos;
            }
        }
        i++;
    }

    while (totalNinos > 0 && habitaciones.length < 4 && totalAdultos > 0) {
        const habAdultos = Math.min(totalAdultos, 1);
        const habNinos = Math.min(totalNinos, maxNinos, 4 - habAdultos);
        habitaciones.push({ adultos: habAdultos, ninos: habNinos });
        totalAdultos -= habAdultos;
        totalNinos -= habNinos;
    }

    return habitaciones;
}


export async function configurar_habitacionesAdultos(page, habitaciones, edadesNinos = [], edadesInfantes = []) {
    const todasEdades = [...edadesNinos, ...edadesInfantes];
    let edadIdx = 0;

    // --- Abrir dropdown ---
    const dropdownBtn = await page.waitForSelector('[id$="init-compositor-all:roomsSH:dropdown"]', { state: 'visible' });
    await dropdownBtn.click();
    await page.waitForTimeout(500);

    // Fuerza apertura si no se abrió
    await page.evaluate(() => {
        const btn = document.querySelector('[id$="init-compositor-all:roomsSH:dropdown"]');
        if (btn && !btn.parentElement.classList.contains('open')) {
            btn.parentElement.classList.add('open');
            btn.classList.add('ui-inputwrapper-focus');
        }
    });
    await page.waitForTimeout(500);

    // --- Configurar habitación 1 ---
    console.log('Configurando habitación 1...');
    const selectAdultos0 = await page.waitForSelector('[id$="init-compositor-all:roomsSH:distri:0:adults"]', { state: 'visible' });
    await selectAdultos0.selectOption({ value: String(habitaciones[0].adultos) });
    await page.evaluate(el => el.dispatchEvent(new Event('change')), selectAdultos0);
    await page.waitForTimeout(1500);

    const selectNinos0 = await page.waitForSelector('[id$="init-compositor-all:roomsSH:distri:0:children"]');
    await selectNinos0.selectOption({ value: String(habitaciones[0].ninos) });
    await page.evaluate(el => el.dispatchEvent(new Event('change')), selectNinos0);
    await page.waitForTimeout(1500);

    for (let n = 0; n < habitaciones[0].ninos; n++) {
        const selectEdad = await page.waitForSelector(`[id$="init-compositor-all:roomsSH:distri:0:childAges:${n}:age"]`, { state: 'visible' });

        const edad = edadIdx < todasEdades.length ? String(todasEdades[edadIdx]) : '4';
        await selectEdad.selectOption({ value: edad }).catch(err => console.log("⚠️ Error seleccionando edad:", err));
        await selectEdad.selectOption({ value: edad });
        await page.evaluate(el => el.dispatchEvent(new Event('change')), selectEdad);
        edadIdx++;
        await page.waitForTimeout(500);
    }

    // --- Crear y configurar demás habitaciones ---
    for (let i = 1; i < habitaciones.length; i++) {
        console.log(`Creando y configurando habitación ${i + 1}...`);
        const btnAdd = await page.waitForSelector('[id$="init-compositor-all:roomsSH:addRoom"]', { state: 'visible' });
        await btnAdd.click();

        // Esperar hasta que se renderice la nueva habitación
        await page.waitForSelector(`[id$="init-compositor-all:roomsSH:distri:${i}:adults"]`, { state: 'visible', timeout: 60000 });

        // Adultos
        const selectAdultos = await page.waitForSelector(`[id$="init-compositor-all:roomsSH:distri:${i}:adults"]`, { state: 'visible' });
        await selectAdultos.selectOption({ value: String(habitaciones[i].adultos) });
        await page.evaluate(el => el.dispatchEvent(new Event('change')), selectAdultos);
        await page.waitForTimeout(1500);

        // Niños
        const selectNinos = await page.waitForSelector(`[id$="init-compositor-all:roomsSH:distri:${i}:children"]`);
        await selectNinos.selectOption({ value: String(habitaciones[i].ninos) });
        await page.evaluate(el => el.dispatchEvent(new Event('change')), selectNinos);
        await page.waitForTimeout(1500);

        // Edades
        for (let n = 0; n < habitaciones[i].ninos; n++) {
            const selectEdad = await page.waitForSelector(`[id$="init-compositor-all:roomsSH:distri:${i}:childAges:${n}:age"]`, { state: 'visible' });
            const edad = edadIdx < todasEdades.length ? String(todasEdades[edadIdx]) : '4';
            await selectEdad.selectOption({ value: edad });
            await page.evaluate(el => el.dispatchEvent(new Event('change')), selectEdad);
            edadIdx++;
            await page.waitForTimeout(500);
        }
    }

    // --- Aceptar ---
    const btnAceptar = await page.waitForSelector('[id$="init-compositor-all:roomsSH:accept"]', { state: 'visible' });
    await btnAceptar.click();
    await page.waitForTimeout(500);
}
