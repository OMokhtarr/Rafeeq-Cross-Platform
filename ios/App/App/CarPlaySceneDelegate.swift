import CarPlay
import RafeeqCore

/// The app on the car's screen: reciters, then their surahs, then CarPlay's
/// own playing screen with Android Auto's extra buttons (speed, pages). It
/// plays without the web view, which a car never opens.
///
/// iOS connects it only once the app is signed with the CarPlay entitlement,
/// which Apple grants on request (codemagic.yaml, CARPLAY).
class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    private var controller: CPInterfaceController?
    private var shownButtons: [Bool] = []

    func templateApplicationScene(
        _ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController
    ) {
        controller = interfaceController
        interfaceController.setRootTemplate(reciters(), animated: false, completion: nil)
        Recitation.shared.onCard = { [weak self] in self?.updateButtons() }
        updateButtons()
    }

    func templateApplicationScene(
        _ scene: CPTemplateApplicationScene, didDisconnectInterfaceController interfaceController: CPInterfaceController
    ) {
        controller = nil
        shownButtons = []
        Recitation.shared.onCard = {}
    }

    private func text(_ english: String, _ arabic: String) -> String { Recitation.shared.isArabic ? arabic : english }

    // MARK: - Lists

    private func reciters() -> CPTemplate {
        list(text("Reciters", "القرّاء"), Reciter.all.filter(\.inCar).map { reciter in
            folder(reciter.name) { [weak self] in self?.surahs(of: reciter) }
        })
    }

    private func surahs(of reciter: Reciter) -> CPTemplate {
        // Some cars show only a dozen rows, so there the surahs go in groups.
        let groups = CarList.groups(of: 114, limit: CPListTemplate.maximumItemCount)
        if groups.count == 1 { return surahs(groups[0], of: reciter) }
        return list(reciter.name, groups.map { group in
            folder("\(name(group.lowerBound)) – \(name(group.upperBound))") { [weak self] in
                self?.surahs(group, of: reciter)
            }
        })
    }

    private func surahs(_ range: ClosedRange<Int>, of reciter: Reciter) -> CPTemplate {
        list(reciter.name, range.map { sura in
            let item = CPListItem(text: SurahNames.arabic[sura], detailText: SurahNames.english[sura])
            item.handler = { [weak self] _, done in
                Recitation.shared.session.playSurah(sura, reciter: reciter.id)
                self?.showPlaying()
                done()
            }
            return item
        })
    }

    private func name(_ sura: Int) -> String { text(SurahNames.english[sura], SurahNames.arabic[sura]) }

    private func list(_ title: String, _ items: [CPListItem]) -> CPListTemplate {
        CPListTemplate(title: title, sections: [CPListSection(items: items)])
    }

    private func folder(_ title: String, _ content: @escaping () -> CPTemplate?) -> CPListItem {
        let item = CPListItem(text: title, detailText: nil)
        item.accessoryType = .disclosureIndicator
        item.handler = { [weak self] _, done in
            if let template = content() { self?.controller?.pushTemplate(template, animated: true, completion: nil) }
            done()
        }
        return item
    }

    private func showPlaying() {
        let playing = CPNowPlayingTemplate.shared
        // Pushing a screen that is already there is an error.
        guard let controller, !controller.templates.contains(playing) else { return }
        controller.pushTemplate(playing, animated: true, completion: nil)
    }

    // MARK: - Playing screen

    private func updateButtons() {
        let session = Recitation.shared.session
        let state = [session.hasPreviousPage, session.hasNextPage, session.isRepeatingPage]
        guard state != shownButtons else { return }
        shownButtons = state

        var buttons: [CPNowPlayingButton] = [CPNowPlayingPlaybackRateButton { _ in session.nextSpeed() }]
        // Nothing to turn in a surah of one page.
        if state[0] || state[1] {
            buttons.append(button("chevron.backward.2", enabled: state[0]) { session.turnPage(by: -1) })
            buttons.append(button("chevron.forward.2", enabled: state[1]) { session.turnPage(by: 1) })
            let again = button("arrow.triangle.2.circlepath.doc.on.clipboard") { session.toggleRepeatPage() }
            again.isSelected = state[2]
            buttons.append(again)
        }
        CPNowPlayingTemplate.shared.updateNowPlayingButtons(buttons)
    }

    private func button(
        _ symbol: String, enabled: Bool = true, _ action: @escaping @MainActor () -> Void
    ) -> CPNowPlayingButton {
        let button = CPNowPlayingImageButton(image: UIImage(systemName: symbol) ?? UIImage()) { _ in action() }
        button.isEnabled = enabled
        return button
    }
}
